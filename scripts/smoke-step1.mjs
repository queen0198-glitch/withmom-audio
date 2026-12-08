// 1단계 통합 점검: wrangler dev(로컬 D1) 가 켜진 상태에서 실행. 사용: node scripts/smoke-step1.mjs [base]
const BASE = process.argv[2] || 'http://localhost:8787';
const PW = 'local-dev-only-1234';
let pass = 0, failN = 0;
const check = (name, cond, extra = '') => { cond ? pass++ : failN++; console.log(`${cond ? '✅' : '❌'} ${name}${extra ? ' — ' + extra : ''}`); };

function client(ip) {
  const jar = new Map();
  return async (path, { method = 'GET', body, headers = {} } = {}) => {
    const h = { 'cf-connecting-ip': ip, ...headers };
    if (method !== 'GET' && !('x-app' in headers)) { h['x-app'] = '1'; h['content-type'] = 'application/json'; }
    if (jar.size) h.cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
    const res = await fetch(BASE + path, { method, headers: h, body: body === undefined ? (method === 'GET' ? undefined : '{}') : JSON.stringify(body) });
    for (const sc of res.headers.getSetCookie()) {
      const [kv] = sc.split(';'); const i = kv.indexOf('=');
      const k = kv.slice(0, i), v = kv.slice(i + 1);
      if (!v || /max-age=0/i.test(sc)) jar.delete(k); else jar.set(k, v);
    }
    let data = {}; try { data = await res.json(); } catch {}
    return { status: res.status, data, headers: res.headers };
  };
}
const B = 'uiwang-gwacheon';

// 공개 지점 정보
{
  const c = client('10.0.0.1');
  const r = await c(`/api/public/branch/${B}`);
  check('지점 정보: 의왕과천점, 구분 의왕/과천', r.status === 200 && r.data.name === '의왕과천점' && r.data.areas.join() === '의왕,과천');
  check('없는 지점 404', (await c('/api/public/branch/nope')).status === 404);
}

// CSRF
{
  const res = await fetch(BASE + '/api/member/login', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'pin=HGD1234' });
  check('CSRF: 헤더 없는 POST 차단', res.status === 403);
}

// 회원 로그인 + 이름/지점/구분 + 대소문자 무시
const phone = client('10.0.0.2');
{
  const r = await phone('/api/member/login', { method: 'POST', body: { branch_code: B, pin: ' hgd1234 ' } });
  check('회원 로그인(소문자·공백 입력)', r.status === 200);
  const me = await phone('/api/member/me');
  check('로그인 후 이름·지점·구분', me.data.name === '홍길동' && me.data.branch.name === '의왕과천점' && me.data.area === '의왕', JSON.stringify(me.data));
  check('회원 응답에 PIN 없음', !JSON.stringify(me.data).includes('HGD'));
  check('API no-store', me.headers.get('cache-control') === 'private, no-store');
}

// 다른 지점 PIN 으로는 로그인 불가 (지점 격리)
{
  const c = client('10.0.0.3');
  const r = await c('/api/member/login', { method: 'POST', body: { branch_code: B, pin: 'TST0001' } });
  check('다른 지점 회원 PIN 은 이 지점에서 거부', r.status === 401);
}

// 중복 로그인 방지
{
  const pc = client('10.0.0.4');
  await pc('/api/member/login', { method: 'POST', body: { branch_code: B, pin: 'HGD1234' } });
  const old = await phone('/api/member/me');
  check('새 기기 로그인 → 이전 기기 401 SESSION_REPLACED', old.status === 401 && old.data.error === 'SESSION_REPLACED', old.data.message);
  check('새 기기는 정상', (await pc('/api/member/me')).status === 200);
  const again = await phone('/api/member/me');
  check('이전 기기 쿠키 삭제됨(다음 요청은 UNAUTHORIZED)', again.status === 401 && again.data.error === 'UNAUTHORIZED');
  await pc('/api/member/logout', { method: 'POST' });
  check('로그아웃 후 401', (await pc('/api/member/me')).status === 401);
}

// 회원 로그인 잠금 (같은 IP 10회 실패)
{
  const c = client('10.0.0.5');
  let last;
  for (let i = 0; i < 10; i++) last = await c('/api/member/login', { method: 'POST', body: { branch_code: B, pin: `ZZZ${1000 + i}` } });
  check('PIN 10회 실패 → 잠금', last.status === 429, last.data.message);
  const ok = await c('/api/member/login', { method: 'POST', body: { branch_code: B, pin: 'HGD1234' } });
  check('잠금 중에는 맞는 PIN 도 거부', ok.status === 429);
  const other = client('10.0.0.6');
  check('다른 IP 는 영향 없음', (await other('/api/member/login', { method: 'POST', body: { branch_code: B, pin: 'KGC5678' } })).status === 200);
}

// 통합관리자 최초 로그인(choi0198) + 권한
const sup = client('10.0.1.1');
{
  const bad = await sup('/api/admin/login', { method: 'POST', body: { login_id: 'choi0198', password: 'wrong' } });
  check('통합관리자 틀린 비밀번호 거부', bad.status === 401);
  const r = await sup('/api/admin/login', { method: 'POST', body: { login_id: 'choi0198', password: PW } });
  check('통합관리자 choi0198 로그인(최초 계정 생성)', r.status === 200, r.data.message);
  const me = await sup('/api/admin/me');
  check('통합관리자 역할 super', me.data.role === 'super');
  const list = await sup('/api/super/branches');
  check('통합관리: 지점 목록', list.status === 200 && list.data.branches.some((b) => b.code === B));
  check('통합관리자는 모든 지점 접근', (await sup('/api/branch/test-branch/info')).status === 200 && (await sup(`/api/branch/${B}/info`)).status === 200);
}

// 지점 관리자 권한/격리
{
  const m = client('10.0.2.1');
  const wrong = await m('/api/admin/login', { method: 'POST', body: { login_id: 'uwgc-admin', password: PW, branch_code: 'test-branch' } });
  check('다른 지점 관리자 화면으로는 로그인 불가', wrong.status === 403);
  const noSuper = await m('/api/admin/login', { method: 'POST', body: { login_id: 'uwgc-admin', password: PW } });
  check('지점 관리자는 통합관리 로그인 불가', noSuper.status === 403);
  const r = await m('/api/admin/login', { method: 'POST', body: { login_id: 'uwgc-admin', password: PW, branch_code: B } });
  check('지점 관리자 로그인', r.status === 200);
  check('자기 지점 정보 접근', (await m(`/api/branch/${B}/info`)).status === 200);
  check('다른 지점 접근 403', (await m('/api/branch/test-branch/info')).status === 403);
  check('통합관리 API 403', (await m('/api/super/branches')).status === 403);
  const m2 = client('10.0.2.2');
  await m2('/api/admin/login', { method: 'POST', body: { login_id: 'uwgc-admin', password: PW, branch_code: B } });
  check('관리자는 여러 기기 동시 로그인 허용', (await m(`/api/branch/${B}/info`)).status === 200 && (await m2(`/api/branch/${B}/info`)).status === 200);
}

// 관리자 로그인 잠금 (5회)
{
  const c = client('10.0.3.1');
  let last;
  for (let i = 0; i < 5; i++) last = await c('/api/admin/login', { method: 'POST', body: { login_id: 'uwgc-admin', password: 'x' + i, branch_code: B } });
  check('관리자 5회 실패 → 잠금', last.status === 429, last.data.message);
}

// 바로가기 manifest
{
  const c = client('10.0.4.1');
  const a = await c(`/manifest/a/${B}.webmanifest`);
  const b = await c(`/manifest/b/${B}.webmanifest`);
  check('관리자용 바로가기', a.data.start_url === `/a/${B}/` && a.data.name === '위드맘 의왕과천점 관리자');
  check('회원용 바로가기', b.data.start_url === `/b/${B}/` && b.data.name === '위드맘 의왕과천점');
  check('두 바로가기는 id 가 달라 따로 설치', a.data.id !== b.data.id);
}

console.log(`\n결과: ${pass} 통과, ${failN} 실패`);
process.exit(failN ? 1 : 0);
