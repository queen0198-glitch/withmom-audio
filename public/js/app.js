// 빌드 없는 바닐라 ES 모듈. 경로별 화면을 나눈다.
//   /admin          관리자(통합관리자, 지점 관리자)
//   /b/{지점코드}    회원 로그인/음원 화면
//   /               안내
import { renderAdmin } from './admin.js';
import { renderMember } from './member.js';

const root = document.getElementById('app');

export function h(html) { root.innerHTML = html; return root; }

function route() {
  const path = location.pathname.replace(/\/+$/, '') || '/';
  root.className = '';
  if (path === '/admin' || path.startsWith('/admin/')) return renderAdmin(root);
  const m = path.match(/^\/b\/([a-z0-9-]{2,30})$/);
  if (m) return renderMember(root, m[1]);
  h(`
    <div class="brand"><img src="/brand/icon-192.png" alt=""><b>위드맘 오디오북</b></div>
    <div class="card">
      <h1>안녕하세요</h1>
      <p class="sub">지점에서 받은 링크로 접속해 PIN 을 입력해 주세요.</p>
    </div>
    <p class="foot"><a href="/admin">관리자</a></p>`);
}

window.addEventListener('popstate', route);
route();

// 서비스워커: 앱 화면(셸)만 캐시. 음원·API 는 캐시하지 않는다.
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
