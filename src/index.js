import { Hono } from 'hono';

const app = new Hono();

// 모든 API 응답 공통 보안 헤더. API 응답은 절대 캐시하지 않는다.
app.use('/api/*', async (c, next) => {
  await next();
  c.header('Cache-Control', 'private, no-store');
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'same-origin');
  c.header('X-Frame-Options', 'DENY');
});

app.get('/api/health', (c) => c.json({ ok: true, app: 'withmom-audio' }));

app.notFound((c) => c.json({ error: 'NOT_FOUND' }, 404));
app.onError((err, c) => {
  console.error('unhandled', err && err.message);
  return c.json({ error: 'SERVER_ERROR' }, 500);
});

export default app;
