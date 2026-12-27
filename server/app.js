import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildBrief } from '../public/lib/brief.js';
import { GenRankError, editionStart } from './genrank.js';
import { COMPANIES } from '../public/lib/companies.js';
import { VERDICTS, companyPath } from '../public/lib/view.js';
import { createJobs, isFresh, readRecords } from './data.js';
import { companyPage, feed, fieldIndex, fieldPage, findPage, homePage, messagePage, noticePage, questionIndex, questionPage, sitemap } from './pages.js';

const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png' };

const ID = /^[\p{L}\p{N}_-]{1,120}$/u;
const MESSAGES = {
  NO_KEY: '아직 GenRank API 키가 연결되지 않아 목록에 있는 회사만 볼 수 있어요.',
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

const byName = new Map(COMPANIES.map((c) => [c.name, c]));
const byCompanyId = new Map(COMPANIES.map((c) => [c.id, c]));
const HOUR = 3600;
/** GenRank의 법인 이름(Samsung Electronics) 대신 목록에 쓴 우리말 이름을 쓴다. */
const ourNames = (b) => ({ ...b, name: byCompanyId.get(b.id)?.name ?? b.name, rivals: b.rivals.map((r) => ({ ...r, name: byCompanyId.get(r.id)?.name ?? r.name })) });

export function createHandler({ client, baseUrl = 'http://localhost:3000', trustProxy = false, jobs = createJobs(), records = readRecords }) {
  const allowMinute = limiter(20, 60_000);
  const allowDay = limiter(150, 24 * 60 * 60 * 1000);
  const untilNextWeek = () => Math.max(60, Math.floor((editionStart(Date.now()) + 7 * 86400_000 - Date.now()) / 1000));
  // 기록은 다음 갱신(월요일 0시 KST)까지 바뀌지 않는다. CDN이 대신 답하면 API 호출이 줄어든다.
  const keep = () => ({ 'Cache-Control': `public, max-age=300, s-maxage=${untilNextWeek()}` });
  // 공고는 날마다 바뀌므로 화면은 한 시간만 보관한다.
  const hourly = () => ({ 'Cache-Control': `public, max-age=60, s-maxage=${Math.min(HOUR, untilNextWeek())}, stale-while-revalidate=${HOUR}` });
  const json = (res, status, body, headers = {}) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
    res.end(JSON.stringify(body));
  };
  const send = (res, body, type = 'text/html', status = 200, headers = hourly()) => { res.writeHead(status, { 'Content-Type': `${type}; charset=utf-8`, ...headers }); res.end(body); };
  const limited = (req) => {
    const forwarded = trustProxy ? req.headers['x-forwarded-for']?.split(',').at(-1).trim() : null;
    const who = forwarded || req.socket.remoteAddress;
    return !allowMinute(who) || !allowDay(who);
  };

  let index = null;
  /** 저장된 기록에서 회사, 질문, 분야 목록을 한 번만 만든다. */
  async function library() {
    if (index) return index;
    const saved = await records();
    const briefs = COMPANIES.map((c) => saved.briefs[c.id]).filter(Boolean).map(ourNames);
    return (index = { saved, briefs, byId: new Map(briefs.map((b) => [b.id, b])), pages: questionIndex(briefs), fields: fieldIndex(briefs) });
  }

  /** 이번 주에 저장한 기록이면 그대로 쓴다. 새 주가 시작됐으면 API를 읽고, 읽지 못하면 지난 기록을 쓴다. */
  async function briefOf(id, { refresh = false } = {}) {
    const { saved, byId } = await library();
    const old = byId.get(id);
    if (old && !refresh && isFresh(saved)) return { brief: old, done: true };
    if (!client) { if (old) return { brief: old, done: false }; throw new GenRankError(503, 'NO_KEY'); }
    try {
      const brief = await loadBrief(client, id);
      if (old && brief.missing.length) return { brief: old, done: false };
      return { brief: ourNames(brief), done: !brief.missing.length };
    } catch (e) {
      if (old && (e.status === 429 || e.status >= 500)) return { brief: old, done: false };
      throw e;
    }
  }
  const messageOf = (e) => MESSAGES[e.code] ?? 'GenRank에서 답이 오지 않아요. 잠시 뒤 다시 해 주세요.';

  async function api(req, res, url) {
    if (url.pathname === '/api/status') return json(res, 200, { live: Boolean(client) });
    if (url.pathname === '/api/jobs') {
      const company = byName.get(url.searchParams.get('c'));
      const list = await jobs.of(company);
      if (!list) return json(res, 404, { code: 'NOT_FOUND', message: '이 회사의 공고는 자동으로 받지 못해요.' });
      const brief = ({ id, title, role, posted, lastSeen }) => ({ id, title, role, posted, lastSeen });
      return json(res, 200, { updated: list.updated, open: list.open.map(brief), closed: list.closed.map(brief) }, hourly());
    }
    // 담아 둔 회사에 새 소식이 있는지: 새 공고, 공고 마감, 새 측정 주.
    if (url.pathname === '/api/watch') {
      const company = byName.get(url.searchParams.get('c'));
      if (!company) return json(res, 404, { code: 'NOT_FOUND', message: '목록에 없는 회사예요.' });
      const since = url.searchParams.get('since') ?? '', job = url.searchParams.get('job');
      const [list, { byId }] = await Promise.all([jobs.of(company), library()]);
      const b = byId.get(company.id), c = b?.career[0];
      return json(res, 200, {
        open: list?.open.length ?? null, fresh: list?.open.filter((j) => j.posted > since).length ?? 0,
        jobOpen: job && list ? list.open.some((j) => String(j.id) === job) : null,
        week: b?.week ?? null, rank: c ? { field: c.name, now: c.points.at(-1).rank, before: c.points.at(-2)?.rank ?? null, url: c.url } : null,
      }, hourly());
    }
    if (limited(req)) return json(res, 429, { code: 'RATE_LIMITED', message: MESSAGES.RATE_LIMITED });
    if (url.pathname === '/api/search') {
      if (!client) return json(res, 503, { code: 'NO_KEY', message: MESSAGES.NO_KEY });
      const q = (url.searchParams.get('q') ?? '').trim();
      if (q.length < 2 || q.length > 100) return json(res, 400, { code: 'BAD_NAME', message: '회사 이름을 두 글자 이상 적어 주세요.' });
      return json(res, 200, { companies: await findCompanies(client, q) }, keep());
    }
    if (url.pathname === '/api/brief') {
      const id = url.searchParams.get('id') ?? '';
      if (!ID.test(id)) return json(res, 400, { code: 'BAD_ID', message: '회사를 다시 골라 주세요.' });
      // scripts/update-records.js가 새 주의 기록을 모을 때는 저장된 것을 건너뛴다.
      const { brief, done } = await briefOf(id, { refresh: url.searchParams.has('refresh') });
      return json(res, 200, brief, done ? keep() : {});
    }
    return json(res, 404, { code: 'NOT_FOUND', message: '없는 주소예요.' });
  }

  async function site(req, res, url) {
    const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    const lost = (title, text, status = 404) => send(res, messagePage({ baseUrl, title, text }), 'text/html', status, { 'Cache-Control': 'no-store' });
    const [kind, key, sub, id] = parts;
    if (!kind) {
      const [{ briefs, pages }, allJobs] = await Promise.all([library(), jobs.all()]);
      return send(res, homePage({ baseUrl, briefs, allJobs, pages }));
    }
    if (kind === 'robots.txt') return send(res, `User-agent: *\nAllow: /\nSitemap: ${baseUrl}/sitemap.xml\n`, 'text/plain');
    if (kind === 'sitemap.xml' || kind === 'feed.xml') {
      const [lib, allJobs] = await Promise.all([library(), jobs.all()]);
      return send(res, (kind === 'feed.xml' ? feed : sitemap)({ baseUrl, ...lib, allJobs }), kind === 'feed.xml' ? 'application/rss+xml' : 'application/xml');
    }
    if (kind === 'find') {
      const q = (url.searchParams.get('q') ?? '').trim().slice(0, 100);
      const go = (name) => { res.writeHead(302, { Location: companyPath(name), 'Cache-Control': 'no-store' }); res.end(); };
      if (byName.has(q)) return go(q);
      if (q.length < 2) return lost('회사 이름을 적어 주세요', '두 글자 이상 적으면 찾을 수 있어요.', 400);
      if (!client || limited(req)) return lost('지금은 찾을 수 없어요', MESSAGES[client ? 'RATE_LIMITED' : 'NO_KEY'], 503);
      const companies = await findCompanies(client, q);
      const sure = companies.filter((c) => c.sure);
      if (sure.length === 1) return go(byCompanyId.get(sure[0].id)?.name ?? sure[0].id);
      return send(res, findPage({ baseUrl, q, companies }), 'text/html', companies.length ? 200 : 404, { 'Cache-Control': 'no-store' });
    }
    if (kind === 'question' || kind === 'field') {
      const [{ briefs, pages, fields }, allJobs] = await Promise.all([library(), jobs.all()]);
      const jobsById = new Map(allJobs.map((j) => [j.company.id, j]));
      const item = kind === 'question' ? pages.get(key) : fields.get(key);
      if (!item) return lost('이번 주 기록에 없는 화면이에요', '질문과 분야는 매주 바뀌어요. 첫 화면에서 회사를 골라 주세요.');
      return send(res, kind === 'question' ? questionPage({ baseUrl, q: item, briefs, jobsById }) : fieldPage({ baseUrl, f: item, jobsById }));
    }
    if (kind === 'company' && key && parts.length <= 4 && (!sub || ['job', 'notice'].includes(sub))) {
      const listed = byName.get(key);
      if (!listed && (!ID.test(key) || limited(req))) return lost('회사를 찾지 못했어요', '첫 화면에서 이름으로 다시 찾아 주세요.');
      const [{ briefs, pages }, list] = await Promise.all([library(), jobs.of(listed)]);
      let brief = null, done = false, problem = '';
      try { ({ brief, done } = await briefOf(listed?.id ?? key)); } catch (e) {
        if (!(e instanceof GenRankError)) throw e;
        if (!listed) return lost(e.status === 404 ? '이 회사의 기록이 없어요' : '지금은 불러오지 못했어요', messageOf(e), e.status === 404 ? 404 : 503);
        problem = messageOf(e);
      }
      if (sub === 'notice') {
        if (!VERDICTS[id] || !brief) return lost('이 통지서를 찾지 못했어요', problem || '주소가 잘렸을 수 있어요. 첫 화면에서 회사를 골라 직접 심사해 보세요.', problem ? 503 : 404);
        const marks = (k) => (url.searchParams.get(k) ?? '').split('.');
        return send(res, noticePage({ baseUrl, company: listed ?? { id: brief.id, name: brief.name }, brief, briefs, jobs: list, verdict: id, ok: marks('ok'), ask: marks('ask') }), 'text/html', 200, done ? hourly() : { 'Cache-Control': 'no-store' });
      }
      let job = null;
      if (sub) {
        const same = (j) => String(j.id) === id;
        const open = list?.open.find(same);
        job = open ? { ...open, open: true } : list?.closed.find(same) ?? null;
        if (!job) return lost('이 공고는 기록에 없어요', '주소가 바뀌었거나 오래전에 마감된 공고예요. 첫 화면에서 열린 공고를 골라 주세요.');
      }
      return send(res, companyPage({ baseUrl, company: listed ?? { id: brief.id, name: brief.name }, brief, problem, jobs: list, job, role: url.searchParams.get('role'), pages, briefs, index: Boolean(listed) }), 'text/html', 200, done ? hourly() : { 'Cache-Control': 'no-store' });
    }
    return lost('없는 주소예요', '첫 화면에서 회사를 골라 주세요.');
  }

  return async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    let url;
    try {
      url = new URL(req.url, 'http://local');
      // Vercel은 화면 주소를 /api/page?__path=... 로 넘겨준다.
      if (url.searchParams.has('__path')) { const rest = new URLSearchParams(url.search); rest.delete('__path'); url = new URL(`${url.searchParams.get('__path')}?${rest}`, 'http://local'); }
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { code: 'METHOD', message: '지원하지 않는 요청이에요.' });
      if (url.pathname.startsWith('/api/')) return await api(req, res, url);
      const type = TYPES[path.extname(url.pathname)];
      const file = path.join(PUBLIC, decodeURIComponent(url.pathname));
      if (type && file.startsWith(PUBLIC)) {
        const body = await readFile(file);
        res.writeHead(200, { 'Content-Type': type.startsWith('image/png') ? type : `${type}; charset=utf-8`, 'Cache-Control': 'no-cache' });
        return res.end(body);
      }
      return await site(req, res, url);
    } catch (e) {
      const screen = url && !url.pathname.startsWith('/api/');
      if (e instanceof GenRankError) {
        const status = [401, 403].includes(e.status) ? 502 : e.status;
        if (screen) return send(res, messagePage({ baseUrl, title: '지금은 불러오지 못했어요', text: messageOf(e) }), 'text/html', status, { 'Cache-Control': 'no-store' });
        return json(res, status, { code: e.code, message: messageOf(e) }, e.retryAfter ? { 'Retry-After': String(e.retryAfter) } : {});
      }
      const missing = ['ENOENT', 'EISDIR'].includes(e.code) || e instanceof URIError || e.code === 'ERR_INVALID_ARG_VALUE';
      if (!missing) console.error(e);
      if (screen) return send(res, messagePage({ baseUrl, title: missing ? '없는 주소예요' : '문제가 생겼어요', text: missing ? '첫 화면에서 회사를 골라 주세요.' : '잠시 뒤 다시 해 주세요.' }), 'text/html', missing ? 404 : 500, { 'Cache-Control': 'no-store' });
      json(res, missing ? 404 : 500, missing ? { code: 'NOT_FOUND', message: '없는 주소예요.' } : { code: 'INTERNAL', message: '문제가 생겼어요. 잠시 뒤 다시 해 주세요.' });
    }
  };
}

export const createApp = (options) => createServer(createHandler(options));
