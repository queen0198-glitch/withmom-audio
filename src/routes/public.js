import { Hono } from 'hono';
import { fail, parseAreas } from '../lib/http.js';

const r = new Hono();

// 로그인 화면에 보여줄 지점 정보(공개). 비활성 지점은 없는 것처럼 처리.
r.get('/branch/:code', async (c) => {
  const b = await c.env.DB.prepare('SELECT code, name, areas FROM branches WHERE code = ? AND active = 1')
    .bind(c.req.param('code')).first();
  if (!b) return fail(c, 404, 'BRANCH_NOT_FOUND', '지점을 찾을 수 없습니다. 링크를 다시 확인해 주세요.');
  return c.json({ code: b.code, name: b.name, areas: parseAreas(b.areas) });
});

export default r;
