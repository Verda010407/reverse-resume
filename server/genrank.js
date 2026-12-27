import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

export class GenRankError extends Error {
  constructor(status, code, retryAfter = null) {
    super(code);
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

const HOUR = 60 * 60 * 1000;
const WEEK = 7 * 24 * HOUR;
const MAX_WAIT = 25_000;

/** 순위는 매주 일요일(KST)에 바뀐다. 월요일 0시(KST)마다 저장한 응답을 새로 읽는다. */
export function editionStart(t) {
  const firstMonday = Date.UTC(1970, 0, 4, 15); // 1970-01-05 월요일 0시 KST
  return firstMonday + Math.floor((t - firstMonday) / WEEK) * WEEK;
}

const nextKstMidnight = (t) => (Math.floor((t + 9 * HOUR) / (24 * HOUR)) + 1) * 24 * HOUR - 9 * HOUR;

/** 응답 헤더가 알려주는 남은 횟수를 따라간다. 등록 여부나 요일에 따라 한도가 달라져도 그대로 맞는다. */
function createBudget({ now, sleep }) {
  let minute = null, quotaUntil = 0;
  return {
    async take() {
      if (now() < quotaUntil) throw new GenRankError(429, 'QUOTA_EXCEEDED', Math.ceil((quotaUntil - now()) / 1000));
      while (minute && now() < minute.reset && minute.left <= 0) {
        const wait = minute.reset - now();
        if (wait > MAX_WAIT) throw new GenRankError(429, 'RATE_LIMITED', Math.ceil(wait / 1000));
        await sleep(wait + 250);
      }
      if (minute && now() < minute.reset) minute.left -= 1;
    },
    learn(res, code) {
      const num = (h) => (res.headers.has(h) ? Number(res.headers.get(h)) : null);
      const left = num('x-ratelimit-remaining'), reset = num('x-ratelimit-reset');
      if (left !== null && reset) minute = { left: minute?.reset === reset * 1000 ? Math.min(left, minute.left) : left, reset: reset * 1000 };
      const retry = num('retry-after');
      if (code === 'RATE_LIMITED') minute = { left: 0, reset: now() + (retry || 60) * 1000 };
      if (code === 'QUOTA_EXCEEDED') quotaUntil = now() + (retry || 3600) * 1000;
      else if (num('x-quota-remaining') === 0 || num('x-quota-month-remaining') === 0) quotaUntil = nextKstMidnight(now());
    },
  };
}

/** GenRank API v2 클라이언트. 호출 한도를 아끼려고 응답을 다음 측정 때까지 디스크에 보관한다. */
export function createClient({ key, cacheDir, base = 'https://www.genrank.com/api/v2', fetchFn = fetch, now = Date.now, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const budget = createBudget({ now, sleep });
  const inflight = new Map();
  const fileOf = (url) => path.join(cacheDir, `${createHash('sha256').update(url).digest('hex')}.json`);
  const readCache = async (url) => {
    try { return JSON.parse(await readFile(fileOf(url), 'utf8')); } catch { return null; }
  };
  const writeCache = async (url, entry) => {
    try {
      await mkdir(cacheDir, { recursive: true });
      await writeFile(fileOf(url), JSON.stringify({ at: now(), ...entry }));
    } catch (e) { console.warn('캐시를 저장하지 못했습니다:', e.message); }
  };

  async function request(url, hops = 0) {
    await budget.take();
    let res;
    try {
      res = await fetchFn(url, { headers: { Authorization: `Bearer ${key}` }, redirect: 'manual', signal: AbortSignal.timeout(20_000) });
    } catch { throw new GenRankError(503, 'UNAVAILABLE'); }
    const body = await res.json().catch(() => null);
    budget.learn(res, body?.code);
    // 합쳐진 브랜드는 301과 함께 새 id를 준다.
    if (res.status === 301 && body?.redirected_to?.id && hops === 0) {
      const next = new URL(url);
      next.pathname = next.pathname.replace(/\/entities\/[^/]+/, `/entities/${encodeURIComponent(body.redirected_to.id)}`);
      return request(next.href, 1);
    }
    if (!res.ok || !body) throw new GenRankError(res.ok ? 502 : res.status, body?.code ?? 'UNAVAILABLE', Number(res.headers.get('retry-after')) || null);
    return body;
  }

  async function get(route, params = {}) {
    const url = new URL(base + route);
    for (const [k, v] of Object.entries({ language: 'ko', ...params })) url.searchParams.set(k, v);
    const href = url.href;
    if (inflight.has(href)) return inflight.get(href);
    const job = (async () => {
      const saved = await readCache(href);
      // 없는 회사라는 답도 저장해 두고 다시 묻지 않는다.
      const reuse = () => { if (saved.none) throw new GenRankError(...saved.none); return saved.body; };
      if (saved && saved.at >= editionStart(now())) return reuse();
      try {
        const body = await request(href);
        await writeCache(href, { body });
        return body;
      } catch (e) {
        // 한도 초과나 장애일 때는 지난 응답이라도 보여준다.
        if (saved && (e.status === 429 || e.status >= 500)) return reuse();
        if (e.status === 404 || e.status === 410) await writeCache(href, { none: [e.status, e.code] });
        throw e;
      }
    })().finally(() => inflight.delete(href));
    inflight.set(href, job);
    return job;
  }

  const id = encodeURIComponent;
  return {
    search: (q) => get('/entities/search', { q, limit: 20 }),
    searchSite: (domain) => get('/entities/search', { domain, limit: 20 }),
    detail: (e) => get(`/entities/${id(e)}`),
    history: (e) => get(`/entities/${id(e)}/history`, { weeks: 26, categories: 3 }),
    graph: (e) => get(`/entities/${id(e)}/graph`, { limit: 10 }),
    answers: (slug) => get(`/questions/${id(slug)}/results`),
  };
}
