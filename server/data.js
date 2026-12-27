// 화면에 쓸 자료를 고른다. 이번 주 기록이 저장돼 있으면 그것을 쓰고, 새 주가 시작됐으면 GenRank API를 다시 읽는다.
import { readFile } from 'node:fs/promises';
import { COMPANIES } from '../public/lib/companies.js';
import { editionStart } from './genrank.js';

const RAW = 'https://raw.githubusercontent.com/Verda010407/reverse-resume/main/public/data/jobs/';
const local = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8').then(JSON.parse);
const HALF_HOUR = 30 * 60_000;

let records = null;
/** scripts/update-records.js가 매주 API로 받아 저장한 회사별 기록. */
export async function readRecords() {
  records ??= await local('data/records.json').catch((e) => { console.warn('저장된 기록이 없습니다:', e.message); return { savedAt: 0, briefs: {} }; });
  return records;
}
export const isFresh = (saved, now = Date.now()) => Date.parse(saved.savedAt) >= editionStart(now);

/**
 * 채용공고는 매일 저장소에 커밋된다. 다시 배포하지 않아도 새 공고가 보이도록 저장소에서 바로 읽고,
 * 읽지 못하면 배포할 때 들어간 파일을 쓴다.
 */
export function createJobs({ fetchFn = fetch, remote = true, now = Date.now } = {}) {
  const memory = new Map();
  const read = async (key) => {
    const hit = memory.get(key);
    if (hit && now() - hit.at < HALF_HOUR) return hit.value;
    let value = null;
    if (remote) {
      try {
        const res = await fetchFn(`${RAW}${key}.json`, { signal: AbortSignal.timeout(4000) });
        if (res.ok) value = await res.json();
      } catch { /* 아래에서 배포된 파일을 읽는다 */ }
    }
    value ??= await local(`public/data/jobs/${key}.json`);
    memory.set(key, { at: now(), value });
    return value;
  };
  return {
    of: (company) => (company?.jobs ? read(company.jobs) : Promise.resolve(null)),
    /** 공고가 있는 회사 전부: [{ company, updated, open, closed }] */
    all: () => Promise.all(COMPANIES.filter((c) => c.jobs).map(async (company) => ({ company, ...await read(company.jobs) }))),
  };
}
