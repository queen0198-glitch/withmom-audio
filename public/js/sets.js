// 음원 검색 결과 목록 (관리자 미리보기·회원 화면 공통)
import { esc } from './api.js';

export const setList = (sets, playable = false) => sets.length
  ? `<ul class="sets">${sets.map((s) => `<li>
      <div><b>${esc(s.title)}</b>${s.folder ? `<br><small>📁 ${esc(s.folder)}</small>` : ''}
        ${s.tracks.length > 1 ? `<br><small>${s.tracks.map((t) => esc(t.label)).join(' · ')}</small>` : ''}</div>
      ${playable ? `<button class="sm" data-play="${esc(s.id)}" disabled title="재생은 다음 단계에서 연결됩니다">▶ 듣기</button>` : ''}
    </li>`).join('')}</ul>`
  : '<p class="empty">검색 결과가 없습니다.</p>';
