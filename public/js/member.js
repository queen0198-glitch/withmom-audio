// 0단계: 화면 틀만. 지점명 조회와 PIN 로그인은 1단계에서 연결한다.
export function renderMember(root, branchCode) {
  root.innerHTML = `
    <div class="brand"><img src="/brand/icon-192.png" alt=""><b>위드맘 오디오북</b></div>
    <div class="card">
      <h1 id="bname">${branchCode === 'uiwang' ? '의왕점' : branchCode === 'gwacheon' ? '과천점' : '지점'}</h1>
      <p class="sub">지점에서 받은 PIN 을 입력하세요.</p>
      <form id="f">
        <label for="pin">PIN</label>
        <input id="pin" class="pin" inputmode="text" autocomplete="one-time-code" placeholder="예) HGD1234" maxlength="12" required>
        <button class="block" type="submit">들어가기</button>
        <p class="msg" id="msg"></p>
      </form>
    </div>`;
  root.querySelector('#f').addEventListener('submit', (e) => {
    e.preventDefault();
    root.querySelector('#msg').textContent = '로그인 기능은 다음 단계에서 연결됩니다.';
  });
}
