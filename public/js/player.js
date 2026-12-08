// 음원 플레이어: 배속, ±10초, 탐색바, CD 자동 이어 재생, 휴대폰 잠금화면 제어.
// 음원은 재생 버튼을 누를 때만 받아온다(미리 다운로드 없음). 주소는 10분짜리 임시 주소.
import { api, esc } from './api.js';

const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];
const SPEED_KEY = 'wma_speed';
const fmt = (s) => {
  if (!isFinite(s) || s < 0) return '0:00';
  s = Math.floor(s);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
};

let P = null; // 현재 플레이어 상태

export function closePlayer() {
  if (!P) return;
  P.save?.(true, true);
  clearInterval(P.timer);
  window.removeEventListener('pagehide', P.onHide);
  document.removeEventListener('visibilitychange', P.onHide);
  P.audio.pause();
  P.audio.removeAttribute('src');
  P.audio.load();
  P.el.remove();
  document.body.classList.remove('has-player');
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
  P = null;
}

// set: { title, folder, tracks: [{ id, part, label }], resume? }, opts.onLoggedOut(message), opts.onClose()
export function openPlayer(set, opts = {}) {
  closePlayer();
  const el = document.createElement('section');
  el.className = 'player';
  el.setAttribute('aria-label', '음원 플레이어');
  el.innerHTML = `
    <audio preload="none" controlslist="nodownload noplaybackrate" disableremoteplayback></audio>
    <div class="p-head">
      <div class="p-title"><b>${esc(set.title)}</b><small id="pLabel"></small></div>
      <button class="ghost sm" id="pClose" aria-label="플레이어 닫기">닫기</button>
    </div>
    <div class="p-seek">
      <input type="range" id="pSeek" min="0" max="0" step="1" value="0" aria-label="재생 위치">
      <div class="p-times"><span id="pCur">0:00</span><span id="pStatus"></span><span id="pDur">0:00</span></div>
    </div>
    <div class="p-ctrl">
      <button class="round" id="pBack" aria-label="10초 뒤로">−10<small>초</small></button>
      <button class="round big" id="pPlay" aria-label="재생">▶</button>
      <button class="round" id="pFwd" aria-label="10초 앞으로">+10<small>초</small></button>
    </div>
    <div class="p-speed" role="group" aria-label="재생 속도">
      ${SPEEDS.map((s) => `<button class="chip" data-speed="${s}">${s}x</button>`).join('')}
    </div>
    ${set.tracks.length > 1 ? `<div class="p-tracks">${set.tracks.map((t, i) =>
      `<button class="chip" data-track="${i}">${esc(t.label || `파트 ${i + 1}`)}</button>`).join('')}
      <small>다음 CD 는 자동으로 이어서 재생됩니다.</small></div>` : ''}
    <div class="p-resume" id="pResume" hidden></div>
    <p class="msg" id="pMsg"></p>`;
  document.getElementById('app').appendChild(el);
  document.body.classList.add('has-player');

  const $ = (s) => el.querySelector(s);
  const audio = $('audio');
  const seek = $('#pSeek');
  let speed = Number(localStorage.getItem(SPEED_KEY)) || 1;
  if (!SPEEDS.includes(speed)) speed = 1;
  const st = { el, audio, set, index: 0, retries: 0, seeking: false, wantPlay: false };
  P = st;

  const setStatus = (s) => { $('#pStatus').textContent = s; };
  const showSpeed = () => el.querySelectorAll('[data-speed]').forEach((b) => b.classList.toggle('on', Number(b.dataset.speed) === speed));
  const showTrack = () => {
    const t = set.tracks[st.index];
    $('#pLabel').textContent = t.label ? ` · ${t.label}` : '';
    el.querySelectorAll('[data-track]').forEach((b) => b.classList.toggle('on', Number(b.dataset.track) === st.index));
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: t.label ? `${set.title} (${t.label})` : set.title,
        artist: '위드맘 오디오북',
        artwork: [{ src: '/brand/icon-512.png', sizes: '512x512', type: 'image/png' }],
      });
    }
  };

  let load = async function (index, startAt = 0, autoplay = true) {
    st.index = index;
    showTrack();
    setStatus('불러오는 중…');
    const r = await api(`/api/member/play/${encodeURIComponent(set.tracks[index].id)}`);
    if (P !== st) return; // 그 사이 닫힘
    if (r.status === 401) { closePlayer(); opts.onLoggedOut?.(r.data.message); return; }
    if (!r.ok) { setStatus(''); $('#pMsg').textContent = r.data.message || '재생할 수 없습니다.'; return; }
    $('#pMsg').textContent = '';
    audio.src = r.data.src;
    audio.defaultPlaybackRate = speed;
    if (startAt > 0) audio.addEventListener('loadedmetadata', () => { audio.currentTime = startAt; }, { once: true });
    if (autoplay) audio.play().catch(() => setStatus(''));
  };

  // 재생 오류: 로그아웃(다른 기기 로그인 등)이면 알리고, 아니면 임시 주소를 새로 받아 같은 위치부터 이어서 재생
  audio.addEventListener('error', async () => {
    if (!audio.getAttribute('src') || P !== st) return;
    const at = audio.currentTime || 0;
    const wasPlaying = !audio.paused || st.wantPlay;
    const me = await api('/api/member/me');
    if (me.status === 401) { closePlayer(); opts.onLoggedOut?.(me.data.message); return; }
    if (st.retries++ >= 3) { setStatus(''); $('#pMsg').textContent = '재생 중 문제가 생겼습니다. 잠시 후 다시 시도해 주세요.'; return; }
    load(st.index, at, wasPlaying);
  });

  audio.addEventListener('loadedmetadata', () => { seek.max = Math.floor(audio.duration || 0); $('#pDur').textContent = fmt(audio.duration); });
  audio.addEventListener('timeupdate', () => {
    if (!st.seeking) seek.value = Math.floor(audio.currentTime);
    $('#pCur').textContent = fmt(audio.currentTime);
    if ('mediaSession' in navigator && navigator.mediaSession.setPositionState && isFinite(audio.duration)) {
      try { navigator.mediaSession.setPositionState({ duration: audio.duration, playbackRate: audio.playbackRate, position: audio.currentTime }); } catch {}
    }
  });
  audio.addEventListener('playing', () => { st.retries = 0; st.wantPlay = true; setStatus(''); $('#pPlay').textContent = '⏸'; $('#pPlay').setAttribute('aria-label', '일시정지'); });
  audio.addEventListener('pause', () => { st.wantPlay = false; $('#pPlay').textContent = '▶'; $('#pPlay').setAttribute('aria-label', '재생'); });
  audio.addEventListener('waiting', () => setStatus('불러오는 중…'));
  audio.addEventListener('ratechange', () => { if (audio.playbackRate !== speed) audio.playbackRate = speed; });
  audio.addEventListener('loadstart', () => { audio.playbackRate = speed; });
  audio.addEventListener('ended', () => {
    if (st.index + 1 < set.tracks.length) load(st.index + 1);
    else { setStatus('끝까지 들었어요'); seek.value = seek.max; }
  });

  const skip = (sec) => {
    if (!audio.getAttribute('src')) return;
    const d = isFinite(audio.duration) ? audio.duration : Infinity;
    audio.currentTime = Math.max(0, Math.min(d - 0.5, audio.currentTime + sec));
  };
  const toggle = () => {
    if (!audio.getAttribute('src')) return load(st.index);
    if (audio.paused) audio.play().catch(() => {}); else audio.pause();
  };

  $('#pPlay').addEventListener('click', toggle);
  $('#pBack').addEventListener('click', () => skip(-10));
  $('#pFwd').addEventListener('click', () => skip(10));
  $('#pClose').addEventListener('click', () => { closePlayer(); opts.onClose?.(); });
  seek.addEventListener('input', () => { st.seeking = true; $('#pCur').textContent = fmt(Number(seek.value)); });
  seek.addEventListener('change', () => { st.seeking = false; if (audio.getAttribute('src')) audio.currentTime = Number(seek.value); });
  el.querySelectorAll('[data-speed]').forEach((b) => b.addEventListener('click', () => {
    speed = Number(b.dataset.speed);
    localStorage.setItem(SPEED_KEY, String(speed));
    audio.defaultPlaybackRate = speed;
    audio.playbackRate = speed;
    showSpeed();
  }));
  el.querySelectorAll('[data-track]').forEach((b) => b.addEventListener('click', () => load(Number(b.dataset.track))));
  el.addEventListener('contextmenu', (e) => e.preventDefault());

  if ('mediaSession' in navigator) {
    const ms = navigator.mediaSession;
    const h = (a, fn) => { try { ms.setActionHandler(a, fn); } catch {} };
    h('play', () => audio.play().catch(() => {}));
    h('pause', () => audio.pause());
    h('seekbackward', () => skip(-10));
    h('seekforward', () => skip(10));
    h('seekto', (d) => { if (d.seekTime != null) audio.currentTime = d.seekTime; });
    h('previoustrack', st.index > 0 || set.tracks.length > 1 ? () => st.index > 0 && load(st.index - 1) : null);
    h('nexttrack', set.tracks.length > 1 ? () => st.index + 1 < set.tracks.length && load(st.index + 1) : null);
  }

  // ---------- 이어듣기 위치 저장 ----------
  // 재생 중 20초마다(위치가 바뀐 경우만), 멈춤·CD 끝·화면 이탈·닫기 때 저장. 20초보다 자주 저장하지 않는다.
  let lastSaved = { index: -1, pos: -1 };
  st.save = (force = false, leaving = false, atEnd = false) => {
    if (!audio.getAttribute('src') || !isFinite(audio.duration)) return;
    const pos = atEnd ? audio.duration : audio.currentTime;
    // 화면을 떠날 때는 중복이어도 항상 보낸다(직전 저장이 페이지 이동으로 취소됐을 수 있음)
    if (!leaving && lastSaved.index === st.index && Math.abs(lastSaved.pos - pos) < (force ? 0.5 : 1)) return;
    lastSaved = { index: st.index, pos };
    const body = { track: set.tracks[st.index].id, position: Math.round(pos * 10) / 10, duration: Math.round(audio.duration * 10) / 10 };
    // 화면을 떠날 때는 sendBeacon(페이지가 닫혀도 브라우저가 끝까지 보내 줌)
    if (leaving && navigator.sendBeacon &&
        navigator.sendBeacon('/api/member/progress-beacon', new Blob([JSON.stringify(body)], { type: 'text/plain' }))) return;
    api('/api/member/progress', { method: 'POST', keepalive: true, body });
  };
  st.timer = setInterval(() => { if (!audio.paused) st.save(); }, 20000);
  audio.addEventListener('pause', () => { if (!audio.ended) st.save(true); });
  audio.addEventListener('ended', () => st.save(true, false, true), { capture: true });
  st.onHide = (e) => { if (e.type === 'pagehide' || document.visibilityState === 'hidden') st.save(true, true); };
  window.addEventListener('pagehide', st.onHide);
  document.addEventListener('visibilitychange', st.onHide);
  const origLoad = load;
  load = (index, startAt = 0, autoplay = true) => {
    if (index !== st.index) st.save(true); // CD 를 바꾸기 전에 지금 위치 저장
    return origLoad(index, startAt, autoplay);
  };

  showSpeed();
  const r = set.resume;
  if (r) {
    // 이어서 듣기 / 처음부터 고르기
    const idx = Math.max(0, set.tracks.findIndex((t) => t.id === r.track));
    const where = r.next ? `${r.label || '다음 CD'} 처음부터` : `${r.label ? r.label + ' · ' : ''}${fmt(r.position)}`;
    const box = $('#pResume');
    box.hidden = false;
    box.innerHTML = `<p>지난번에 듣던 곳이 있어요.</p>
      <button id="pCont">▶ 이어서 듣기 (${esc(where)})</button>
      <button class="ghost" id="pStart">처음부터</button>`;
    st.index = idx;
    showTrack();
    $('#pCur').textContent = fmt(r.position);
    if (r.duration) { $('#pDur').textContent = fmt(r.duration); seek.max = r.duration; seek.value = r.position; }
    $('#pCont').onclick = () => { box.hidden = true; load(idx, r.position); };
    $('#pStart').onclick = () => { box.hidden = true; load(0, 0); };
    $('#pCont').focus();
  } else {
    load(0); // 사용자가 [듣기]를 눌렀을 때 바로 재생
  }
  return st;
}
