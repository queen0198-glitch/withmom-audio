import { api, esc, setManifest, brandBar } from './api.js';

let poll = null;

export async function renderMember(root, code, notice = '') {
  clearInterval(poll);
  const pub = await api(`/api/public/branch/${encodeURIComponent(code)}`);
  if (!pub.ok) {
    root.innerHTML = brandBar('위드맘 오디오북') + `<div class="card"><h1>지점을 찾을 수 없습니다</h1><p class="sub">지점에서 받은 링크를 다시 확인해 주세요.</p></div>`;
    return;
  }
  const bname = pub.data.name;
  setManifest(`/manifest/b/${code}.webmanifest`, '#E0785A');
  document.title = `위드맘 ${bname}`;

  const me = await api('/api/member/me');
  if (!me.ok) {
    const msg = notice || (me.data.error === 'SESSION_REPLACED' || me.data.error === 'INACTIVE' ? me.data.message : '');
    return showLogin(root, code, bname, msg);
  }
  showHome(root, code, me.data);
}

function showLogin(root, code, bname, notice) {
  root.innerHTML = brandBar('위드맘 오디오북') + `
    <div class="card">
      <h1>${esc(bname)}</h1>
      <p class="sub">지점에서 받은 PIN 을 입력하세요.</p>
      ${notice ? `<p class="notice">${esc(notice)}</p>` : ''}
      <form id="f">
        <label for="pin">PIN</label>
        <input id="pin" class="pin" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="예) HGD1234" maxlength="12" required>
        <button class="block" type="submit">들어가기</button>
        <p class="msg" id="msg"></p>
      </form>
    </div>`;
  const f = root.querySelector('#f');
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = f.querySelector('button');
    btn.disabled = true;
    const r = await api('/api/member/login', { method: 'POST', body: { branch_code: code, pin: f.pin.value } });
    btn.disabled = false;
    if (r.ok) return renderMember(root, code);
    f.querySelector('#msg').textContent = r.data.message || '로그인에 실패했습니다.';
    f.pin.select();
  });
}

function showHome(root, code, me) {
  const where = me.area ? `${me.branch.name}(${me.area})` : me.branch.name;
  root.innerHTML = brandBar('위드맘 오디오북', `<button class="ghost sm" id="logout">로그아웃</button>`) + `
    <div class="hello"><b>${esc(me.name)}</b>님 · ${esc(where)}</div>
    <div class="card">
      <h1>음원 듣기</h1>
      <p class="sub">음원 검색과 플레이어는 다음 단계에서 연결됩니다.</p>
    </div>`;
  root.querySelector('#logout').addEventListener('click', async () => {
    await api('/api/member/logout', { method: 'POST' });
    renderMember(root, code);
  });
  // 다른 기기에서 로그인되면 이 화면을 로그아웃 상태로 바꾼다
  const check = async () => {
    const r = await api('/api/member/me');
    if (!r.ok && r.status === 401) { clearInterval(poll); renderMember(root, code, r.data.message); }
  };
  poll = setInterval(() => { if (document.visibilityState === 'visible') check(); }, 60000);
  document.onvisibilitychange = () => { if (document.visibilityState === 'visible') check(); };
}
