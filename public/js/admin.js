// 0단계: 화면 틀만. 로그인 동작은 1단계에서 연결한다.
export function renderAdmin(root) {
  root.className = 'wide';
  root.innerHTML = `
    <div class="brand"><img src="/brand/icon-192.png" alt=""><b>위드맘 오디오북 · 관리자</b></div>
    <div class="card" style="max-width:420px">
      <h1>관리자 로그인</h1>
      <form id="f" autocomplete="on">
        <label for="id">아이디</label>
        <input id="id" name="username" autocomplete="username" required>
        <label for="pw">비밀번호</label>
        <input id="pw" name="password" type="password" autocomplete="current-password" required>
        <button class="block" type="submit">로그인</button>
        <p class="msg" id="msg"></p>
      </form>
    </div>`;
  root.querySelector('#f').addEventListener('submit', (e) => {
    e.preventDefault();
    root.querySelector('#msg').textContent = '로그인 기능은 다음 단계에서 연결됩니다.';
  });
}
