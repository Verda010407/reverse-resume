import { tmpdir } from 'node:os';
import path from 'node:path';
import { createClient } from './genrank.js';
import { createHandler } from './app.js';

const { GENRANK_API_KEY: key, BASE_URL, VERCEL_PROJECT_PRODUCTION_URL: host } = process.env;
const client = key ? createClient({ key, cacheDir: path.join(tmpdir(), 'genrank') }) : null;

export default createHandler({ client, baseUrl: (BASE_URL ?? `https://${host}`).replace(/\/$/, ''), trustProxy: true });
