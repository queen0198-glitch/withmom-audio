import { Hono } from 'hono';
import { csrfGuard, fail } from './lib/http.js';
import publicRoutes from './routes/public.js';
import memberRoutes from './routes/member.js';
import adminRoutes, { requireAdmin, requireSuper, branchScope } from './routes/admin.js';
import superRoutes from './routes/super.js';
import memberAdminRoutes from './routes/members.js';
import { syncAudio } from './lib/audio-sync.js';
import { memberPlay, stream } from './routes/stream.js';

export const app = new Hono();

// 모든 API 응답 공통 보안 헤더. API 응답은 절대 캐시하지 않는다.
app.use('/api/*', async (c, next) => {
  await next();
  c.header('Cache-Control', 'private, no-store');
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'same-origin');
  c.header('X-Frame-Options', 'DENY');
});
app.use('/api/*', csrfGuard);

app.get('/api/health', (c) => c.json({ ok: true, app: 'withmom-audio' }));

app.route('/api/public', publicRoutes);
app.route('/api/member', memberRoutes);
app.route('/api/member', memberPlay);
app.route('/api/stream', stream);
app.route('/api/admin', adminRoutes);

// 지점 관리자 API (manager: 자기 지점만, super: 모든 지점)
const branchApi = new Hono();
branchApi.use('*', requireAdmin, branchScope);
branchApi.get('/info', (c) => {
  const b = c.get('branch');
  return c.json({ code: b.code, name: b.name, areas: b.areas });
});
branchApi.route('/', memberAdminRoutes);
app.route('/api/branch/:code', branchApi);

// 통합관리 API (super 만)
const superApi = new Hono();
superApi.use('*', requireAdmin, requireSuper);
superApi.route('/', superRoutes);
app.route('/api/super', superApi);

// 바로가기(PWA) manifest: 링크마다 따로 설치되도록 id/start_url/scope 를 다르게 준다.
//   /manifest/admin/main.webmanifest   통합관리 (/admin/)
//   /manifest/a/{code}.webmanifest     지점 관리자 (/a/{code}/)
//   /manifest/b/{code}.webmanifest     회원 (/b/{code}/)
app.get('/manifest/:kind/:file', async (c) => {
  const kind = c.req.param('kind');
  const code = c.req.param('file').replace(/\.webmanifest$/, '');
  let name, short, scope;
  if (kind === 'admin') {
    name = '위드맘 통합관리'; short = '위드맘 통합'; scope = '/admin/';
  } else if (kind === 'a' || kind === 'b') {
    const b = await c.env.DB.prepare('SELECT name FROM branches WHERE code = ? AND active = 1').bind(code).first();
    if (!b) return c.notFound();
    scope = `/${kind}/${code}/`;
    name = kind === 'a' ? `위드맘 ${b.name} 관리자` : `위드맘 ${b.name}`;
    short = kind === 'a' ? `${b.name} 관리` : b.name;
  } else {
    return c.notFound();
  }
  const icon = kind === 'b' ? 'icon' : 'icon-admin';
  return c.body(JSON.stringify({
    id: scope, name, short_name: short, lang: 'ko', start_url: scope, scope,
    display: 'standalone', background_color: '#FFF8F1', theme_color: kind === 'b' ? '#E0785A' : '#5B6C8F',
    icons: [
      { src: `/brand/${icon}-192.png`, sizes: '192x192', type: 'image/png' },
      { src: `/brand/${icon}-512.png`, sizes: '512x512', type: 'image/png' },
      { src: `/brand/${icon}-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }), 200, { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'no-cache' });
});

app.notFound((c) => fail(c, 404, 'NOT_FOUND', '없는 주소입니다.'));
app.onError((err, c) => {
  console.error('unhandled', err && err.message);
  return fail(c, 500, 'SERVER_ERROR', '잠시 후 다시 시도해 주세요.');
});

export default {
  fetch: app.fetch,
  // 하루 한 번 R2 목록 동기화 (production 의 Cron Trigger)
  scheduled(event, env, ctx) {
    ctx.waitUntil(syncAudio(env, 'cron').catch((e) => console.error('cron sync failed', e && e.message)));
  },
};
