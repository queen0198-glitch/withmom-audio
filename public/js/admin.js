import { api, esc, setManifest, brandBar } from './api.js';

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
  const origin = location.origin;
  const rows = (r.data.branches || []).map((b) => `
    <tr>
      <td><b>${esc(b.name)}</b>${b.active ? '' : ' <span class="tag">비활성</span>'}<br><small>${esc(b.areas.join(' · ') || '구분 없음')}</small></td>
      <td>${linkCell(`${origin}/a/${b.code}/`)}</td>
    </tr>`).join('');
  root.innerHTML = brandBar('위드맘 통합관리', `<div class="who">${esc(me.data.login_id)} <button class="ghost sm" id="logout">로그아웃</button></div>`) + `
    <div class="card">
      <h1>지점</h1>
      <p class="sub">지점 관리자용 링크를 복사해 각 지점에 보내세요. 회원용 링크는 각 지점 관리자가 회원 등록 후 PIN 과 함께 직접 보냅니다. (지점 추가는 2단계에서 연결)</p>
      <div class="table-wrap"><table>
        <thead><tr><th>지점</th><th>관리자용 링크</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
    </div>`;
  logoutBtn(root, again);
  bindCopy(root);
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
  root.innerHTML = brandBar(`위드맘 ${esc(bname)} 관리자`, `<div class="who">${esc(me.data.login_id)} <button class="ghost sm" id="logout">로그아웃</button></div>`) + `
    <div class="card">
      <h1>회원 관리</h1>
      <p class="sub">회원 가입·탈퇴, PIN 관리 화면은 3단계에서 연결됩니다.</p>
      <p>회원 구분: ${esc(info.data.areas.join(' · ') || '없음')}</p>
      <p>회원용 링크: ${linkCell(`${location.origin}/b/${code}/`)}</p>
      <p class="sub">회원을 등록하면 이 링크와 PIN 을 함께 복사하거나 카카오톡 등으로 바로 보낼 수 있습니다(3단계).</p>
    </div>`;
  logoutBtn(root, again);
  bindCopy(root);
}
