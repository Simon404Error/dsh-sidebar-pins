import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { createPersistence, InvalidPins } from './persistence.js';

export const inject = ['connection'];
export function apply(ctx) {
  const profile = process.env.DSH_PROFILE_DIR || process.env.DSH_HOME;
  const profileId = profile
    ? createHash('sha256').update(path.resolve(profile).toLowerCase()).digest('hex').slice(0, 20)
    : 'default';
  const directory = path.dirname(fileURLToPath(import.meta.url));
  const state = createPersistence(path.join(directory, 'state', `${profileId}.json`));
  const json = (value, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } });
  ctx.effect(() => ctx.connection.fetch.register({
    path: '/api/local-sidebar-pins',
    methods: ['GET', 'POST'],
    requestBody: 'buffered',
    async fetch(request) {
      if (request.method === 'GET') return json(state.snapshot());
      try {
        if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || '')) {
          return json({ error: '需要 JSON 请求' }, 415);
        }
        const body = await request.text();
        if (Buffer.byteLength(body, 'utf8') > 65536) return json({ error: '请求过大' }, 413);
        const parsed = JSON.parse(body);
        return json(state.update(parsed?.changes));
      } catch (error) {
        if (error instanceof InvalidPins || error instanceof SyntaxError) return json({ error: '固定状态修改格式不正确' }, 400);
        console.error('[侧栏固定状态保存] 写入失败：', error.code || error.name);
        return json({ error: '固定状态写入失败，将自动重试' }, 500);
      }
    },
  }), 'local-sidebar-pins: authenticated state endpoint');
}
