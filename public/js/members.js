// 지점 관리자: 회원 관리 화면 (/a/{code}/)
import { api, esc } from './api.js';
import { suggestInitials } from './initials.js';

const fmtDate = (s) => (s ? s.slice(0, 10) : '-');
// DB 시간은 UTC → 한국 시간으로 표시
const fmtKst = (s) => {
  if (!s) return '-';
  const d = new Date(s.replace(' ', 'T') + 'Z');
  return d.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
};

export function shareText(branchName, code, m) {
  return `[위드맘 ${branchName}] ${m.name}님, 음원 사이트 링크와 로그인 PIN 입니다.\n` +
    `링크: ${location.origin}/b/${code}/\nPIN: ${m.pin}\n` +
    `링크를 열고 '홈 화면에 추가'(바탕화면 바로가기)를 하면 앱처럼 쓸 수 있어요.`;
}

export async function renderMembers(el, branch, admin) {
  const state = { status: 'active', area: '', q: '' };
  const areas = branch.areas;

  el.innerHTML = `
    <div class="card">
      <div class="row-between"><h1>회원 관리</h1><button id="addMember">+ 회원 등록</button></div>
      <div id="sendBox"></div>
      <div class="toolbar">
        <input id="q" type="search" placeholder="이름 · 연락처 · PIN 검색" autocomplete="off">
        ${areas.length ? `<div class="chips" id="areaChips">
          <button class="chip on" data-area="">전체</button>
          ${areas.map((a) => `<button class="chip" data-area="${esc(a)}">${esc(a)}</button>`).join('')}
        </div>` : ''}
        <div class="chips" id="statusChips">
          <button class="chip on" data-status="active">이용 중</button>
          <button class="chip" data-status="left">탈퇴</button>
        </div>
      </div>
      <p class="sub" id="count"></p>
      <div class="table-wrap"><table class="members">
        <thead><tr><th>이름</th>${areas.length ? '<th>구분</th>' : ''}<th>연락처</th><th>PIN</th><th id="dateHead">최근 접속</th><th></th></tr></thead>
        <tbody id="rows"></tbody>
      </table></div>
    </div>
    <dialog id="mdlg"></dialog>`;

  const rows = el.querySelector('#rows');
  const dlg = el.querySelector('#mdlg');
  let list = [];

  async function load() {
    const qs = new URLSearchParams({ status: state.status, area: state.area, q: state.q });
    const r = await api(`/api/branch/${branch.code}/members?${qs}`);
    if (!r.ok) { rows.innerHTML = `<tr><td colspan="6">${esc(r.data.message || '불러오지 못했습니다.')}</td></tr>`; return; }
    list = r.data.members;
    el.querySelector('#count').textContent = `${state.status === 'left' ? '탈퇴 회원' : '이용 중 회원'} ${list.length}명`;
    el.querySelector('#dateHead').textContent = state.status === 'left' ? '탈퇴일' : '최근 접속';
    rows.innerHTML = list.map((m) => `
      <tr>
        <td><b>${esc(m.name)}</b>${m.memo ? `<br><small>${esc(m.memo)}</small>` : ''}</td>
        ${areas.length ? `<td>${esc(m.area)}</td>` : ''}
        <td>${esc(m.phone)}</td>
        <td><code class="pin-code">${esc(m.pin)}</code></td>
        <td><small>${state.status === 'left' ? fmtDate(m.left_at) : fmtKst(m.last_login_at)}</small></td>
        <td class="actions">${state.status === 'active'
          ? `<button class="sm" data-send="${m.id}">보내기</button>
             <button class="ghost sm" data-edit="${m.id}">수정</button>
             <button class="ghost sm" data-leave="${m.id}">탈퇴</button>`
          : `<button class="ghost sm" data-restore="${m.id}">복구</button>
             ${admin.role === 'super' ? `<button class="ghost sm danger" data-delete="${m.id}">완전 삭제</button>` : ''}`}
        </td>
      </tr>`).join('') || `<tr><td colspan="6" class="empty">회원이 없습니다.</td></tr>`;
  }

  // 검색·필터
  let t;
  el.querySelector('#q').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { state.q = e.target.value.trim(); load(); }, 250); });
  el.querySelectorAll('[data-area]').forEach((b) => b.addEventListener('click', () => {
    el.querySelectorAll('[data-area]').forEach((x) => x.classList.toggle('on', x === b)); state.area = b.dataset.area; load();
  }));
  el.querySelectorAll('[data-status]').forEach((b) => b.addEventListener('click', () => {
    el.querySelectorAll('[data-status]').forEach((x) => x.classList.toggle('on', x === b)); state.status = b.dataset.status; load();
  }));

  // 목록 버튼
  rows.addEventListener('click', async (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const id = Number(btn.dataset.send || btn.dataset.edit || btn.dataset.leave || btn.dataset.restore || btn.dataset.delete);
    const m = list.find((x) => x.id === id);
    if (!m) return;
    if (btn.dataset.send) return showSend(m, '');
    if (btn.dataset.edit) return openForm(m);
    if (btn.dataset.leave) {
      if (!confirm(`${m.name} 회원을 탈퇴 처리할까요?\n바로 로그아웃되고 로그인할 수 없게 됩니다. (기록은 남고 '탈퇴' 목록에서 복구할 수 있습니다)`)) return;
      const r = await api(`/api/branch/${branch.code}/members/${id}/leave`, { method: 'POST' });
      if (!r.ok) return alert(r.data.message);
      return load();
    }
    if (btn.dataset.restore) {
      if (!confirm(`${m.name} 회원을 복구할까요? 같은 PIN 으로 다시 로그인할 수 있습니다.`)) return;
      const r = await api(`/api/branch/${branch.code}/members/${id}/restore`, { method: 'POST' });
      if (!r.ok) return alert(r.data.message);
      return load();
    }
    if (btn.dataset.delete) {
      if (!confirm(`${m.name} 회원을 완전히 삭제할까요? 재생 기록과 즐겨찾기까지 모두 지워지고 되돌릴 수 없습니다.`)) return;
      const r = await api(`/api/branch/${branch.code}/members/${id}`, { method: 'DELETE' });
      if (!r.ok) return alert(r.data.message);
      return load();
    }
  });

  // 회원 링크 + PIN 보내기
  function showSend(m, title) {
    const text = shareText(branch.name, branch.code, m);
    const box = el.querySelector('#sendBox');
    const digits = m.phone.replace(/[^0-9]/g, '');
    box.innerHTML = `<div class="result">
      <div class="row-between"><b>${title || `${esc(m.name)}님에게 보내기`}</b><button class="ghost sm" id="closeSend">닫기</button></div>
      <pre>${esc(text)}</pre>
      <div class="send-btns">
        <button class="sm" id="copySend">안내 문구 복사</button>
        ${navigator.share ? '<button class="sm" id="shareSend">카카오톡 등으로 공유</button>' : ''}
        <a class="btn sm" href="sms:${digits}?body=${encodeURIComponent(text)}">문자 보내기 (${esc(m.phone)})</a>
      </div>
    </div>`;
    box.querySelector('#closeSend').onclick = () => { box.innerHTML = ''; };
    box.querySelector('#copySend').onclick = async (ev) => {
      try { await navigator.clipboard.writeText(text); ev.target.textContent = '복사됨'; }
      catch { prompt('아래 문구를 복사하세요', text); }
    };
    box.querySelector('#shareSend')?.addEventListener('click', () => navigator.share({ text }).catch(() => {}));
    box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  // 등록/수정 폼
  function openForm(m = null) {
    const isNew = !m;
    const pinMatch = m ? m.pin.match(/^([A-Z]+)([0-9]{4})$/) : null;
    dlg.innerHTML = `<form method="dialog" id="f" autocomplete="off">
      <h2>${isNew ? '회원 등록' : `회원 수정 · ${esc(m.name)}`}</h2>
      <label>이름</label><input name="name" required maxlength="30" value="${esc(m?.name || '')}">
      <label>연락처</label><input name="phone" required inputmode="tel" placeholder="010-1234-5678" value="${esc(m?.phone || '')}">
      <label>지점</label><div class="fixed">${esc(branch.name)}</div>
      ${areas.length ? `<label>구분</label><div class="chips">${areas.map((a) => `
        <label class="chip radio"><input type="radio" name="area" value="${esc(a)}" ${m?.area === a ? 'checked' : ''} required> ${esc(a)}</label>`).join('')}</div>` : ''}
      <label>PIN (영문 약자 + 숫자 4자리)</label>
      <div class="pin-row">
        <input name="ini" class="pin" maxlength="4" placeholder="HGD" value="${esc(pinMatch?.[1] || '')}">
        <input name="num" class="pin" maxlength="4" inputmode="numeric" placeholder="1234" value="${esc(pinMatch?.[2] || '')}">
        <button type="button" class="ghost sm" id="autoNum">번호 자동</button>
      </div>
      <small class="sub">이름을 입력하면 영문 약자를 추천합니다. 고칠 수 있어요.${isNew ? '' : ' PIN 을 바꾸면 회원은 새 PIN 으로 다시 로그인해야 합니다.'}</small>
      <label>메모 (선택)</label><input name="memo" maxlength="200" value="${esc(m?.memo || '')}">
      <p class="msg" id="msg"></p>
      <div class="row-end"><button type="button" class="ghost" id="cancel">취소</button><button type="submit">${isNew ? '등록' : '저장'}</button></div>
    </form>`;
    const f = dlg.querySelector('form');
    const msg = f.querySelector('#msg');
    let iniTouched = !isNew;
    f.ini.addEventListener('input', () => { iniTouched = true; f.ini.value = f.ini.value.toUpperCase().replace(/[^A-Z]/g, ''); });
    f.num.addEventListener('input', () => { f.num.value = f.num.value.replace(/[^0-9]/g, ''); });
    f.name.addEventListener('input', () => { if (!iniTouched) f.ini.value = suggestInitials(f.name.value); });
    f.querySelector('#autoNum').addEventListener('click', async () => {
      const r = await api(`/api/branch/${branch.code}/pin-suggest?initials=${encodeURIComponent(f.ini.value)}`);
      if (!r.ok) { msg.textContent = r.data.message; return; }
      msg.textContent = '';
      f.num.value = r.data.pin.slice(-4);
    });
    f.querySelector('#cancel').addEventListener('click', () => dlg.close());
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = { name: f.name.value.trim(), phone: f.phone.value, pin: f.ini.value + f.num.value, memo: f.memo.value };
      if (areas.length) body.area = f.querySelector('input[name=area]:checked')?.value || '';
      const btn = f.querySelector('button[type=submit]');
      btn.disabled = true;
      const r = isNew
        ? await api(`/api/branch/${branch.code}/members`, { method: 'POST', body })
        : await api(`/api/branch/${branch.code}/members/${m.id}`, { method: 'PUT', body });
      btn.disabled = false;
      if (!r.ok) { msg.textContent = r.data.message; return; }
      dlg.close();
      await load();
      if (isNew) showSend(r.data.member, `${esc(r.data.member.name)}님을 등록했습니다. 아래 링크와 PIN 을 보내세요.`);
      else if (r.data.pin_changed) showSend(r.data.member, `${esc(r.data.member.name)}님의 PIN 을 바꿨습니다. 새 PIN 을 보내세요.`);
    });
    dlg.showModal();
    f.name.focus();
  }

  el.querySelector('#addMember').addEventListener('click', () => openForm());
  await load();
}
