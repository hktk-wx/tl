import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import bcrypt from 'bcryptjs';
import { db } from './db';

export async function authPreHandler(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  try {
    await req.jwtVerify();
  } catch {
    reply.code(401).send({ error: '未登录或登录已过期' });
  }
}

export function uid(req: FastifyRequest): number {
  const u = (req as unknown as { user?: { sub?: string } }).user;
  return Number(u?.sub ?? 0);
}

export function registerAuth(app: FastifyInstance) {
  app.post('/api/auth/login', async (req, reply) => {
    const { username, password } = (req.body ?? {}) as { username?: string; password?: string };
    if (!username || !password) return reply.code(400).send({ error: '请输入账号和密码' });
    const r = await db.execute('SELECT * FROM users WHERE username = ?', [username]);
    const user = r.rows[0] as any as { id: number; username: string; password_hash: string } | undefined;
    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return reply.code(401).send({ error: '账号或密码错误' });
    }
    const token = app.jwt.sign({ sub: String(user.id), username: user.username });
    return { token, username: user.username };
  });

  app.get('/api/auth/me', { preHandler: [authPreHandler] }, async (req) => {
    const r = await db.execute('SELECT id, username FROM users WHERE id = ?', [uid(req)]);
    return r.rows[0] ?? null;
  });

  app.post('/api/auth/change-password', { preHandler: [authPreHandler] }, async (req, reply) => {
    const { oldPassword, newPassword } = (req.body ?? {}) as { oldPassword?: string; newPassword?: string };
    const r = await db.execute('SELECT * FROM users WHERE id = ?', [uid(req)]);
    const user = r.rows[0] as any as { password_hash: string } | undefined;
    if (!user || !bcrypt.compareSync(oldPassword ?? '', user.password_hash)) {
      return reply.code(400).send({ error: '原密码错误' });
    }
    if (!newPassword || newPassword.length < 6) return reply.code(400).send({ error: '新密码至少 6 位' });
    await db.execute('UPDATE users SET password_hash = ? WHERE id = ?', [bcrypt.hashSync(newPassword, 10), uid(req)]);
    return { ok: true };
  });
}
