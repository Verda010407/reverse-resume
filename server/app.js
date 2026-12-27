import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildBrief } from '../public/lib/brief.js';
import { GenRankError, editionStart } from './genrank.js';
import { SAVED } from './saved.js';

const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };

const MESSAGES = {
  RATE_LIMITED: '지금 조회가 몰렸어요. 1분 뒤에 다시 해 주세요.',
  QUOTA_EXCEEDED: '조회 한도를 다 썼어요. 한도가 다시 채워진 뒤에 해 주세요.',
  NOT_FOUND: '이 회사를 GenRank에서 찾지 못했어요.',
  GONE: '이 회사는 GenRank에서 삭제됐어요.',
  UNAUTHORIZED: '서버의 GenRank API 키가 올바르지 않아요. 운영자에게 알려 주세요.',
  FORBIDDEN: '서버의 GenRank API 키로는 조회할 수 없어요. 운영자에게 알려 주세요.',
};

export async function loadBrief(client, id) {
  const detail = await client.detail(id);
  const current = detail.entity.id; // 합쳐진 회사면 처음 받은 id와 다르다.
  const top = (detail.questions ?? []).filter((q) => q.status !== 'retired')
    .map((q) => ({ slug: q.slug, mentions: (q.models ?? []).reduce((n, m) => n + (m.mentions ?? 0), 0) }))
    .sort((a, b) => b.mentions - a.mentions)[0];
  // 회사 정보만 있으면 이력서를 쓸 수 있다. 나머지가 실패하면 빠진 칸으로 알린다.
  const parts = { history: client.history(current), graph: client.graph(current), answers: top?.mentions ? client.answers(top.slug) : Promise.resolve(null) };
  const settled = await Promise.allSettled(Object.values(parts));
  const got = Object.fromEntries(Object.keys(parts).map((k, i) => [k, settled[i].status === 'fulfilled' ? settled[i].value : null]));
  const missing = Object.keys(parts).filter((_, i) => settled[i].status === 'rejected');
  return { ...buildBrief({ detail, ...got }), missing };
}

const FEW = 10;

/**
 * 회사 이름으로 후보를 찾는다. 검색은 "삼성전자 OLED"처럼 이름이 들어간 상품을 먼저 주기도 해서,
 * 이름과 같은 slug를 먼저 열어 본다. 맞으면 그 응답을 이력서에 다시 쓰므로 호출도 한 번 준다.
 */
export async function findCompanies(client, name) {
  const row = (e, sure, id = e.id) => ({ id, name: e.name, answers: e.score_summary?.mentions_4w ?? 0, categories: (e.categories ?? []).slice(0, 2).map((c) => c.name_ko), sure });
  const site = name.match(/^(?:https?:\/\/)?(?:www\.)?((?:[a-z0-9-]+\.)+[a-z]{2,})(?:[/?#].*)?$/i)?.[1].toLowerCase();
  if (site) {
    const { entities = [] } = await client.searchSite(site);
    return entities.map((e) => row(e, true)).filter((c) => c.answers > 0).slice(0, 6);
  }
  const slug = name.toLowerCase().replace(/\s+/g, '-');
  const direct = /^[\p{L}\p{N}-]+$/u.test(slug)
    ? await client.detail(slug).then((d) => d.entity, (e) => { if ([400, 404, 410].includes(e.status)) return null; throw e; })
    : null;
  const hit = direct && !direct.region_id ? row(direct, true, slug) : null;
  if (hit && hit.answers >= FEW) return [hit];
  // 법인 이름은 기록이 적고 브랜드 이름에 몰려 있을 때가 있다 (삼성전자 → 삼성). 홈페이지가 같은 곳을 먼저 찾는다.
  const host = direct?.site?.host;
  let { entities = [] } = host ? await client.searchSite(host) : {};
  if (!entities.some((e) => e.id !== direct?.id && e.score_summary?.mentions_4w >= FEW)) ({ entities = [] } = await client.search(name));
  const found = entities.filter((e) => e.id !== direct?.id).map((e) => row(e, !['sound', 'semantic'].includes(e.match?.kind)));
  return [...(hit ? [hit] : []), ...found].filter((c) => c.answers > 0).sort((a, b) => b.sure - a.sure || b.answers - a.answers).slice(0, 6);
}

function limiter(max, windowMs) {
  const hits = new Map();
  return (who) => {
    const t = Date.now();
    if (hits.size > 5000) for (const [k, v] of hits) if (v.until < t) hits.delete(k);
    const row = hits.get(who);
    if (!row || row.until < t) { hits.set(who, { n: 1, until: t + windowMs }); return true; }
    return ++row.n <= max;
  };
}

export function createHandler({ client, baseUrl = 'http://localhost:3000', trustProxy = false }) {
  const allowMinute = limiter(20, 60_000);
  const allowDay = limiter(150, 24 * 60 * 60 * 1000);
  // 결과는 다음 갱신(월요일 0시 KST)까지 바뀌지 않는다. CDN이 대신 답하면 API 호출이 줄어든다.
  const keep = () => ({ 'Cache-Control': `public, max-age=300, s-maxage=${Math.max(60, Math.floor((editionStart(Date.now()) + 7 * 86400_000 - Date.now()) / 1000))}` });
  const json = (res, status, body, headers = {}) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
    res.end(JSON.stringify(body));
  };

  async function api(req, res, url) {
    if (url.pathname === '/api/status') return json(res, 200, { live: Boolean(client) });
    if (!client) return json(res, 503, { code: 'NO_KEY', message: '아직 실제 데이터에 연결되지 않았어요.' });
    const forwarded = trustProxy ? req.headers['x-forwarded-for']?.split(',').at(-1).trim() : null;
    const who = forwarded || req.socket.remoteAddress;
    if (!allowMinute(who) || !allowDay(who)) return json(res, 429, { code: 'RATE_LIMITED', message: MESSAGES.RATE_LIMITED });
    if (url.pathname === '/api/search') {
      const q = (url.searchParams.get('q') ?? '').trim();
      if (q.length < 2 || q.length > 100) return json(res, 400, { code: 'BAD_NAME', message: '회사 이름을 두 글자 이상 적어 주세요.' });
      return json(res, 200, { companies: await findCompanies(client, q) }, keep());
    }
    if (url.pathname === '/api/brief') {
      const id = url.searchParams.get('id') ?? '';
      if (!/^[\p{L}\p{N}_-]{1,120}$/u.test(id)) return json(res, 400, { code: 'BAD_ID', message: '회사를 다시 골라 주세요.' });
      const saved = SAVED[id];
      const brief = await loadBrief(client, id).catch((e) => { if (saved && (e.status === 429 || e.status >= 500)) return saved; throw e; });
      if (brief === saved || (saved && brief.missing.length)) return json(res, 200, saved);
      return json(res, 200, brief, brief.missing.length ? {} : keep());
    }
    return json(res, 404, { code: 'NOT_FOUND', message: '없는 주소예요.' });
  }

  return async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    try {
      const url = new URL(req.url, 'http://local');
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { code: 'METHOD', message: '지원하지 않는 요청이에요.' });
      if (['/robots.txt', '/api/robots'].includes(url.pathname)) { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end(`User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${baseUrl}/sitemap.xml\n`); }
      if (['/sitemap.xml', '/api/sitemap'].includes(url.pathname)) { res.writeHead(200, { 'Content-Type': 'application/xml' }); return res.end(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${baseUrl}/</loc></url></urlset>`); }
      if (url.pathname.startsWith('/api/')) return await api(req, res, url);
      const file = path.join(PUBLIC, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname));
      if (!file.startsWith(PUBLIC) || !TYPES[path.extname(file)]) return json(res, 404, { code: 'NOT_FOUND', message: '없는 주소예요.' });
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': `${TYPES[path.extname(file)]}; charset=utf-8`, 'Cache-Control': 'no-cache' });
      res.end(body);
    } catch (e) {
      if (e instanceof GenRankError) {
        const status = [401, 403].includes(e.status) ? 502 : e.status;
        return json(res, status, { code: e.code, message: MESSAGES[e.code] ?? 'GenRank에서 답이 오지 않아요. 잠시 뒤 다시 해 주세요.' }, e.retryAfter ? { 'Retry-After': String(e.retryAfter) } : {});
      }
      if (['ENOENT', 'EISDIR'].includes(e.code) || e instanceof URIError || e.code === 'ERR_INVALID_ARG_VALUE') return json(res, 404, { code: 'NOT_FOUND', message: '없는 주소예요.' });
      console.error(e);
      json(res, 500, { code: 'INTERNAL', message: '문제가 생겼어요. 잠시 뒤 다시 해 주세요.' });
    }
  };
}

export const createApp = (options) => createServer(createHandler(options));
