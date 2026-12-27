const ENTITIES = { lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', amp: '&', ndash: '–', mdash: '—', middot: '·', rarr: '→', bull: '•', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', hellip: '…' };
const decode = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e) => (e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITIES[e.toLowerCase()] ?? all));

/** Greenhouse는 HTML을 한 번 더 이스케이프해서 준다. 줄 단위 글로 바꾼다. */
export function toText(content) {
  return decode(decode(content).replace(/<(?:br|\/p|\/li|\/h\d|\/div|\/ul)\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, ''))
    .split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
}

/** 마크다운으로 쓴 공고에서 기호를 걷어 낸다. 토스 공고가 이 형식이다. */
export const plain = (md) => md.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*\*|__|`/g, '').replace(/^#+\s*/gm, '').split('\n').map((l) => l.trim()).filter(Boolean).join('\n');

/** "서류전형 - 직무 인터뷰 – 최종 합격" 같은 한 줄을 단계로 나눈다. 없으면 빈 목록. */
export function findSteps(text) {
  for (const line of text.split('\n')) {
    if (line.length > 260 || !/서류|application/i.test(line) || !/면접|인터뷰|interview/i.test(line)) continue;
    const steps = line.split(/\s*(?:→|➔|▶|>)\s*|\s*[–—]\s*|\s+-\s+/).map((s) => s.replace(/^[-•·\s]*(?:\d+\.\s*)?/, '').trim()).filter(Boolean);
    if (steps.length >= 3 && steps.length <= 9 && steps.every((s) => s.length <= 45)) return steps;
  }
  return [];
}
