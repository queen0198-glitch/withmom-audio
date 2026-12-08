// 빌드 없는 바닐라 ES 모듈. 경로별 화면:
//   /admin/          통합관리 (통합관리자)
//   /a/{지점코드}/    지점 관리자
//   /b/{지점코드}/    회원
import { renderSuper, renderBranchAdmin } from './admin.js';
import { renderMember } from './member.js';
import { esc } from './api.js';

const root = document.getElementById('app');

function route() {
  let path = location.pathname;
  // 바로가기 범위(scope)와 맞추기 위해 끝에 / 를 붙인다
  const m = path.match(/^\/(admin|a\/[a-z0-9-]{2,40}|b\/[a-z0-9-]{2,40})$/);
  if (m) { path += '/'; history.replaceState(null, '', path + location.search); }
  root.className = '';

  if (path === '/admin/') return renderSuper(root);
  let mm = path.match(/^\/a\/([a-z0-9-]{2,40})\/$/);
  if (mm) return renderBranchAdmin(root, mm[1]);
  mm = path.match(/^\/b\/([a-z0-9-]{2,40})\/$/);
  if (mm) return renderMember(root, mm[1]);

  root.innerHTML = `
    <div class="brand"><img src="/brand/icon-192.png" alt=""><b>위드맘 오디오북</b></div>
    <div class="card">
      <h1>안녕하세요</h1>
      <p class="sub">지점에서 받은 링크로 접속해 주세요.</p>
      <p class="sub" style="margin:0">주소: ${esc(location.pathname)}</p>
    </div>`;
}

window.addEventListener('popstate', route);
route();

// 서비스워커: 앱 화면(셸)만 캐시. 음원·API 는 캐시하지 않는다.
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
