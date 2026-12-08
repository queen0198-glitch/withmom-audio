import { api, esc, setManifest, brandBar } from './api.js';
import { renderMembers } from './members.js';
import { setList } from './sets.js';

const loginForm = (title, sub) => `
  <div class="card narrow">
    <h1>${title}</h1>
    ${sub ? `<p class="sub">${sub}</p>` : ''}
    <form id="f" autocomplete="on">
      <label for="id">아이디</label>
      <input id="id" name="username" autocomplete="username" required>
      <label for="pw">비밀번호</label>
      <input id="pw" name="password" type="password" autocomplete="current-password" required>
      <button class="block" type="submit">로그인</button>
      <p class="msg" id="msg"></p>
    </form>
  </div>`;

function bindLogin(root, branchCode, onDone) {
  const f = root.querySelector('#f');
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = f.querySelector('button');
    btn.disabled = true;
    const body = { login_id: f.id.value.trim(), password: f.pw.value };
    if (branchCode) body.branch_code = branchCode;
    const r = await api('/api/admin/login', { method: 'POST', body });
    btn.disabled = false;
    if (r.ok) return onDone();
    f.querySelector('#msg').textContent = r.data.message || '로그인에 실패했습니다.';
    f.pw.value = '';
    f.pw.focus();
  });
}

async function logoutBtn(root, again) {
  root.querySelector('#logout')?.addEventListener('click', async () => {
    await api('/api/admin/logout', { method: 'POST' });
    again();
  });
}

// ---------- 통합관리 /admin/ ----------
export async function renderSuper(root) {
  setManifest('/manifest/admin/main.webmanifest', '#5B6C8F');
  document.title = '위드맘 통합관리';
  root.className = 'wide admin';
  const again = () => renderSuper(root);

  const me = await api('/api/admin/me');
  if (!me.ok || me.data.role !== 'super') {
    root.innerHTML = brandBar('위드맘 통합관리') + loginForm('통합관리자 로그인',
      me.ok ? '지점 관리자 계정으로는 들어올 수 없습니다. 통합관리자 계정으로 로그인해 주세요.' : '');
    return bindLogin(root, null, again);
  }

  const r = await api('/api/super/branches');
  const branches = r.data.branches || [];
  const origin = location.origin;
  const mgrCell = (b) => b.managers.map((m) => `
      <div class="mgr ${m.active ? '' : 'off'}">
        <b>${esc(m.login_id)}</b> <small>${esc(m.name)}${m.active ? '' : ' · 사용 중지'}</small><br>
        <button class="ghost sm" data-reset="${m.id}" data-login="${esc(m.login_id)}">비밀번호 초기화</button>
        <button class="ghost sm" data-toggle="${m.id}" data-active="${m.active}" data-login="${esc(m.login_id)}">${m.active ? '사용 중지' : '다시 사용'}</button>
      </div>`).join('') + `<button class="ghost sm" data-addmgr="${esc(b.code)}" data-bname="${esc(b.name)}">+ 관리자 추가</button>`;
  const rows = branches.map((b) => `
    <tr class="${b.active ? '' : 'off'}">
      <td><b>${esc(b.name)}</b>${b.active ? '' : ' <span class="tag">비활성</span>'}<br>
        <small>코드 ${esc(b.code)} · 구분: ${esc(b.areas.join(' · ') || '없음')}</small><br>
        <button class="ghost sm" data-edit="${esc(b.code)}">수정</button></td>
      <td>${b.member_count}명</td>
      <td>${mgrCell(b)}</td>
      <td>${linkCell(`${origin}/a/${b.code}/`)}</td>
    </tr>`).join('');

  root.innerHTML = brandBar('위드맘 통합관리', whoBox(me.data.login_id)) + `
    <div class="card">
      <div class="row-between"><h1>지점</h1><button id="addBranch">+ 지점 추가</button></div>
      <p class="sub">지점 관리자용 링크를 복사해 각 지점에 보내세요. 회원용 링크는 각 지점 관리자가 회원 등록 후 PIN 과 함께 직접 보냅니다.</p>
      <div id="result"></div>
      <div class="table-wrap"><table>
        <thead><tr><th>지점</th><th>회원</th><th>지점 관리자</th><th>관리자용 링크</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
    </div>
    <div class="card" id="audioCard"></div>
    <dialog id="dlg"></dialog>`;
  logoutBtn(root, again);
  bindPasswordChange(root);
  bindCopy(root);
  renderAudioCard(root.querySelector('#audioCard'));

  const dlg = root.querySelector('#dlg');
  const result = root.querySelector('#result');
  const showResult = (html) => { result.innerHTML = `<div class="result">${html}</div>`; bindCopy(result); result.scrollIntoView({ block: 'nearest' }); };
  const credText = (bname, code, loginId, pw) =>
    `[위드맘 ${bname} 관리자]\n접속 링크: ${origin}/a/${code}/\n아이디: ${loginId}\n임시 비밀번호: ${pw}\n로그인 후 [비밀번호 변경]에서 바꿔 주세요.`;
  const credBox = (title, text) => `<b>${title}</b><pre>${esc(text)}</pre>
      <button class="sm copy" data-url="${esc(text)}">안내 문구 복사</button>
      <small class="warn">임시 비밀번호는 지금 한 번만 보입니다.</small>`;

  // 지점 추가
  root.querySelector('#addBranch').addEventListener('click', () => {
    dlg.innerHTML = `<form method="dialog" id="f">
      <h2>지점 추가</h2>
      <label>지점 이름</label><input name="name" placeholder="예) 안양점" required maxlength="30">
      <label>지점 코드 (링크 주소에 쓰임, 나중에 바꿀 수 없음)</label><input name="code" placeholder="예) anyang" required maxlength="40" pattern="[a-z0-9][a-z0-9-]*[a-z0-9]">
      <label>회원 구분 (선택, 쉼표로 구분)</label><input name="areas" placeholder="예) 안양, 군포">
      <label>첫 지점 관리자 아이디</label><input name="login" placeholder="예) anyang-admin" required maxlength="30">
      <label>관리자 이름 (선택)</label><input name="mname" maxlength="30">
      <p class="msg" id="msg"></p>
      <div class="row-end"><button type="button" class="ghost" value="cancel" id="cancel">취소</button><button type="submit">추가</button></div>
    </form>`;
    openDialog(dlg, async (f) => {
      const res = await api('/api/super/branches', { method: 'POST', body: {
        name: f.name.value.trim(), code: f.code.value.trim(), areas: f.areas.value,
        manager_login_id: f.login.value.trim(), manager_name: f.mname.value.trim() } });
      if (!res.ok) return res.data.message;
      await renderSuper(root);
      root.querySelector('#result') && (root.querySelector('#result').innerHTML = `<div class="result">${credBox(`'${esc(f.name.value.trim())}' 지점을 추가했습니다. 아래 안내를 지점 관리자에게 보내세요.`, credText(f.name.value.trim(), res.data.code, res.data.manager_login_id, res.data.temp_password))}</div>`);
      bindCopy(root.querySelector('#result'));
      return null;
    });
  });

  // 지점 수정
  root.querySelectorAll('[data-edit]').forEach((btn) => btn.addEventListener('click', () => {
    const b = branches.find((x) => x.code === btn.dataset.edit);
    dlg.innerHTML = `<form method="dialog" id="f">
      <h2>지점 수정 · ${esc(b.code)}</h2>
      <label>지점 이름</label><input name="name" value="${esc(b.name)}" required maxlength="30">
      <label>회원 구분 (쉼표로 구분)</label><input name="areas" value="${esc(b.areas.join(', '))}">
      <label class="check"><input type="checkbox" name="active" ${b.active ? 'checked' : ''}> 사용 중 (끄면 이 지점 회원·관리자 로그인이 막힙니다)</label>
      <p class="msg" id="msg"></p>
      <div class="row-end"><button type="button" class="ghost" id="cancel">취소</button><button type="submit">저장</button></div>
    </form>`;
    openDialog(dlg, async (f) => {
      if (b.active && !f.active.checked && !confirm(`${b.name} 을(를) 비활성화할까요? 이 지점 회원과 관리자가 모두 로그아웃됩니다.`)) return '';
      const res = await api(`/api/super/branches/${b.code}`, { method: 'PUT', body: { name: f.name.value.trim(), areas: f.areas.value, active: f.active.checked } });
      if (!res.ok) return res.data.message;
      await renderSuper(root);
      return null;
    });
  }));

  // 관리자 추가
  root.querySelectorAll('[data-addmgr]').forEach((btn) => btn.addEventListener('click', () => {
    const { addmgr: code, bname } = btn.dataset;
    dlg.innerHTML = `<form method="dialog" id="f">
      <h2>${esc(bname)} 관리자 추가</h2>
      <label>아이디</label><input name="login" required maxlength="30">
      <label>이름 (선택)</label><input name="mname" maxlength="30">
      <p class="msg" id="msg"></p>
      <div class="row-end"><button type="button" class="ghost" id="cancel">취소</button><button type="submit">추가</button></div>
    </form>`;
    openDialog(dlg, async (f) => {
      const res = await api('/api/super/managers', { method: 'POST', body: { branch_code: code, login_id: f.login.value.trim(), name: f.mname.value.trim() } });
      if (!res.ok) return res.data.message;
      await renderSuper(root);
      const box = root.querySelector('#result');
      box.innerHTML = `<div class="result">${credBox('관리자를 추가했습니다.', credText(bname, code, res.data.login_id, res.data.temp_password))}</div>`;
      bindCopy(box);
      return null;
    });
  }));

  // 비밀번호 초기화
  root.querySelectorAll('[data-reset]').forEach((btn) => btn.addEventListener('click', async () => {
    if (!confirm(`${btn.dataset.login} 의 비밀번호를 초기화할까요? 그 관리자는 로그아웃되고 임시 비밀번호가 새로 만들어집니다.`)) return;
    const res = await api(`/api/super/managers/${btn.dataset.reset}`, { method: 'PUT', body: { reset_password: true } });
    if (!res.ok) return alert(res.data.message);
    const b = branches.find((x) => x.managers.some((m) => String(m.id) === btn.dataset.reset));
    showResult(credBox('비밀번호를 초기화했습니다.', credText(b.name, b.code, btn.dataset.login, res.data.temp_password)));
  }));

  // 사용 중지 / 다시 사용
  root.querySelectorAll('[data-toggle]').forEach((btn) => btn.addEventListener('click', async () => {
    const on = btn.dataset.active === '1';
    if (on && !confirm(`${btn.dataset.login} 계정을 사용 중지할까요? 바로 로그아웃됩니다.`)) return;
    const res = await api(`/api/super/managers/${btn.dataset.toggle}`, { method: 'PUT', body: { active: !on } });
    if (!res.ok) return alert(res.data.message);
    renderSuper(root);
  }));
}

// ---------- 음원 목록 카드 (통합관리) ----------
const kst = (s) => (s ? new Date(s.replace(' ', 'T') + 'Z').toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) : '-');

async function renderAudioCard(el) {
  const st = await api('/api/super/audio/status');
  const d = st.data;
  const last = d.last_sync;
  el.innerHTML = `
    <div class="row-between"><h1>음원 목록</h1><button id="sync">R2 목록 새로고침</button></div>
    <p class="sub">R2 저장소(withmom-my-audio-book)의 파일 목록을 읽어 검색용 목록을 만듭니다. R2 의 파일은 바꾸지 않습니다. 운영 중에는 매일 새벽 3시쯤 자동으로도 새로고침합니다.</p>
    <div class="stats">
      <div><b>${d.sets ?? 0}</b><small>음원(제목)</small></div>
      <div><b>${d.files ?? 0}</b><small>파일(CD 포함)</small></div>
      <div><b>${d.missing ?? 0}</b><small>R2 에서 사라진 파일</small></div>
    </div>
    <p class="sub">마지막 새로고침: ${last ? `${kst(last.finished_at || last.started_at)} (${last.trigger === 'cron' ? '자동' : '수동'})${last.error ? ' · 실패' : ` · 새 파일 ${last.added}개, 사라진 파일 ${last.removed}개`}` : '아직 없음'}</p>
    <p class="msg" id="syncMsg"></p>
    <label for="aq">검색해 보기 (회원 화면과 같은 결과)</label>
    <input id="aq" type="search" placeholder="예) magic school bus" autocomplete="off">
    <div id="ares"></div>`;
  el.querySelector('#sync').addEventListener('click', async (e) => {
    e.target.disabled = true; e.target.textContent = '가져오는 중…';
    const r = await api('/api/super/audio/sync', { method: 'POST' });
    if (!r.ok) { el.querySelector('#syncMsg').textContent = r.data.message; e.target.disabled = false; e.target.textContent = 'R2 목록 새로고침'; return; }
    renderAudioCard(el);
  });
  let t;
  el.querySelector('#aq').addEventListener('input', (e) => {
    clearTimeout(t);
    t = setTimeout(async () => {
      const q = e.target.value.trim();
      const box = el.querySelector('#ares');
      if (!q) { box.innerHTML = ''; return; }
      const r = await api(`/api/super/audio/search?q=${encodeURIComponent(q)}`);
      box.innerHTML = setList(r.data.sets || []);
    }, 250);
  });
}

// 대화상자: onSubmit 이 문자열을 돌려주면 오류로 표시, null 이면 닫는다
function openDialog(dlg, onSubmit) {
  const f = dlg.querySelector('form');
  dlg.querySelector('#cancel').addEventListener('click', () => dlg.close());
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = f.querySelector('button[type=submit]');
    btn.disabled = true;
    const err = await onSubmit(f);
    btn.disabled = false;
    if (err === null) dlg.close();
    else if (err) f.querySelector('#msg').textContent = err;
  });
  dlg.showModal();
  f.querySelector('input')?.focus();
}

const whoBox = (loginId) => `<div class="who">${esc(loginId)}
  <button class="ghost sm" id="pwchange">비밀번호 변경</button>
  <button class="ghost sm" id="logout">로그아웃</button></div>`;

// 본인 비밀번호 변경 (통합관리자·지점 관리자 공통)
function bindPasswordChange(root) {
  root.querySelector('#pwchange')?.addEventListener('click', () => {
    let dlg = root.querySelector('#pwdlg');
    if (!dlg) { dlg = document.createElement('dialog'); dlg.id = 'pwdlg'; root.appendChild(dlg); }
    dlg.innerHTML = `<form method="dialog">
      <h2>비밀번호 변경</h2>
      <label>지금 비밀번호</label><input name="cur" type="password" autocomplete="current-password" required>
      <label>새 비밀번호 (8자 이상, 영문+숫자)</label><input name="pw1" type="password" autocomplete="new-password" required minlength="8">
      <label>새 비밀번호 확인</label><input name="pw2" type="password" autocomplete="new-password" required minlength="8">
      <p class="msg" id="msg"></p>
      <div class="row-end"><button type="button" class="ghost" id="cancel">취소</button><button type="submit">변경</button></div>
    </form>`;
    openDialog(dlg, async (f) => {
      if (f.pw1.value !== f.pw2.value) return '새 비밀번호가 서로 다릅니다.';
      const res = await api('/api/admin/password', { method: 'POST', body: { current_password: f.cur.value, new_password: f.pw1.value } });
      if (!res.ok) return res.data.message;
      alert('비밀번호를 바꿨습니다. 다른 기기에서는 다시 로그인해야 합니다.');
      return null;
    });
  });
}

const linkCell = (url) => `<code>${esc(url)}</code> <button class="ghost sm copy" data-url="${esc(url)}">복사</button>`;

function bindCopy(root) {
  root.querySelectorAll('.copy').forEach((b) => b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(b.dataset.url); b.textContent = '복사됨'; }
    catch { prompt('아래 주소를 복사하세요', b.dataset.url); }
    setTimeout(() => { b.textContent = '복사'; }, 1500);
  }));
}

// ---------- 지점 관리자 /a/{code}/ ----------
export async function renderBranchAdmin(root, code) {
  root.className = 'wide admin';
  const again = () => renderBranchAdmin(root, code);
  const pub = await api(`/api/public/branch/${encodeURIComponent(code)}`);
  if (!pub.ok) {
    root.innerHTML = brandBar('위드맘') + `<div class="card narrow"><h1>지점을 찾을 수 없습니다</h1><p class="sub">링크를 다시 확인해 주세요.</p></div>`;
    return;
  }
  const bname = pub.data.name;
  setManifest(`/manifest/a/${code}.webmanifest`, '#5B6C8F');
  document.title = `위드맘 ${bname} 관리자`;

  const info = await api(`/api/branch/${encodeURIComponent(code)}/info`);
  if (!info.ok) {
    const sub = info.status === 403 ? '이 지점의 관리자 계정으로 로그인해 주세요.' : '';
    root.innerHTML = brandBar(`위드맘 ${esc(bname)} 관리자`) + loginForm(`${esc(bname)} 관리자 로그인`, sub);
    return bindLogin(root, code, again);
  }
  const me = await api('/api/admin/me');
  root.innerHTML = brandBar(`위드맘 ${esc(bname)} 관리자`, whoBox(me.data.login_id)) + `<div id="members"></div>`;
  logoutBtn(root, again);
  bindPasswordChange(root);
  await renderMembers(root.querySelector('#members'), info.data, me.data);
}
