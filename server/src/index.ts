import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import fjwt from '@fastify/jwt';
import { initDb } from './db';
import { registerAuth } from './auth';
import { registerSSE } from './sse';
import { registerRoutes } from './routes';

// 极简 .env 加载（不引入额外依赖）：把 server/.env 的 KEY=VALUE 注入 process.env
try {
  const raw = readFileSync(resolve(process.cwd(), '.env'), 'utf8');
  for (const line of raw.split('\n')) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].trim();
  }
} catch {
  /* 无 .env 则忽略 */
}

const app = Fastify({ logger: true });

const JWT_SECRET = process.env.JWT_SECRET || 'change-me-please';

await initDb();
await app.register(cors, { origin: true });
await app.register(fjwt, { secret: JWT_SECRET });

app.get('/api/health', async () => ({ ok: true, time: Date.now() }));

registerAuth(app);
registerSSE(app);
registerRoutes(app);

const port = Number(process.env.PORT || 3001);
try {
  await app.listen({ port, host: '0.0.0.0' });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
