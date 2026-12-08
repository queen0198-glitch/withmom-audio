// 음원 검색 결과 목록 (관리자 미리보기·회원 화면 공통)
import { esc } from './api.js';

const mmss = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

export const setList = (sets, playable = false) => sets.length
  ? `<ul class="sets">${sets.map((s) => `<li>
      <div><b>${esc(s.title)}</b>${s.folder ? `<br><small>📁 ${esc(s.folder)}</small>` : ''}
        ${s.tracks.length > 1 ? `<br><small>${s.tracks.map((t) => esc(t.label)).join(' · ')}</small>` : ''}
        ${s.resume ? `<br><small class="resume-hint">⏯ 이어서 듣기 ${esc(s.resume.next ? `${s.resume.label} 처음부터` : `${s.resume.label ? s.resume.label + ' ' : ''}${mmss(s.resume.position)}`)}</small>` : ''}</div>
      ${playable ? `<button class="sm" data-play="${esc(s.id)}">▶ 듣기</button>` : ''}
    </li>`).join('')}</ul>`
  : '<p class="empty">검색 결과가 없습니다.</p>';
