import type { FastifyInstance } from 'fastify';

type Send = (event: string, data: unknown) => void;
const clients = new Set<Send>();

export function broadcast(event: string, data: unknown) {
  for (const send of clients) send(event, data);
}

export function registerSSE(app: FastifyInstance) {
  app.get('/api/events', async (req, reply) => {
    reply.hijack();
    const raw = reply.raw;
    raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    raw.write(`data: ${JSON.stringify({ type: 'hello' })}\n\n`);
    const send: Send = (event, data) => {
      try {
        raw.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      } catch {
        /* ignore */
      }
    };
    clients.add(send);
    req.raw.on('close', () => clients.delete(send));
  });
}
