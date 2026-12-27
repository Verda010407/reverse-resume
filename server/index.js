import { fileURLToPath } from 'node:url';
import { createClient } from './genrank.js';
import { createApp } from './app.js';

const { GENRANK_API_KEY: key, PORT = 3000, BASE_URL, TRUST_PROXY } = process.env;
const client = key ? createClient({ key, cacheDir: fileURLToPath(new URL('../.cache/', import.meta.url)) }) : null;
if (!client) console.warn('GENRANK_API_KEY가 없어 저장된 기록으로만 실행합니다.');
// 직접 실행할 때 쓴다. Vercel에서는 server/vercel.js가 같은 일을 한다.
createApp({ client, baseUrl: (BASE_URL ?? `http://localhost:${PORT}`).replace(/\/$/, ''), trustProxy: TRUST_PROXY === '1' })
  .listen(PORT, () => console.log(`http://localhost:${PORT}`));
