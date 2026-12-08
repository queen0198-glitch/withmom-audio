import { api, esc, setManifest, brandBar } from './api.js';
import { setList } from './sets.js';
import { openPlayer, closePlayer } from './player.js';

let poll = null;

export async function renderMember(root, code, notice = '') {
  clearInterval(poll);
  closePlayer();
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
    <div class="search-bar">
      <input id="q" type="search" placeholder="음원 제목 검색 (영문 대소문자 상관없음)" autocomplete="off" enterkeyhint="search">
    </div>
    <div class="card">
      <div id="results"><p class="sub">듣고 싶은 책 제목을 검색해 보세요. 예) magic tree house</p></div>
    </div>`;
  let t;
  let lastSets = [];
  const loggedOut = (msg) => renderMember(root, code, msg);
  root.querySelector('#results').addEventListener('click', (e) => {
    const b = e.target.closest('[data-play]');
    if (!b) return;
    if (!lastSets.some((s) => s.id === b.dataset.play)) return;
    playSet(b.dataset.play);
  });
  // 플레이어를 열 때마다 최신 이어듣기 위치를 받는다
  async function playSet(trackId) {
    const r = await api(`/api/member/set/${encodeURIComponent(trackId)}`);
    if (r.status === 401) return loggedOut(r.data.message);
    if (!r.ok) return alert(r.data.message || '재생할 수 없습니다.');
    openPlayer(r.data.set, { onLoggedOut: loggedOut, onClose: () => runSearch() });
  }
  async function runSearch() {
      const q = root.querySelector('#q').value.trim();
      const box = root.querySelector('#results');
      if (!q) { box.innerHTML = '<p class="sub">듣고 싶은 책 제목을 검색해 보세요.</p>'; return; }
      const r = await api(`/api/member/search?q=${encodeURIComponent(q)}`);
      if (r.status === 401) return renderMember(root, code, r.data.message);
      lastSets = r.data.sets || [];
      box.innerHTML = `<p class="sub">검색 결과 ${lastSets.length}개</p>` + setList(lastSets, true);
  }
  root.querySelector('#q').addEventListener('input', () => { clearTimeout(t); t = setTimeout(runSearch, 300); });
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
