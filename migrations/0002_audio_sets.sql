-- 음원 세트(같은 폴더·같은 제목의 CD1, CD2…) 묶음 정보. 컬럼 추가만 하므로 이전 코드와 호환.
ALTER TABLE audio_files ADD COLUMN folder TEXT NOT NULL DEFAULT '';
ALTER TABLE audio_files ADD COLUMN set_key TEXT NOT NULL DEFAULT '';
CREATE INDEX idx_audio_set ON audio_files(set_key, part_no);
CREATE INDEX idx_audio_missing ON audio_files(missing);

-- 동기화 기록
CREATE TABLE audio_sync_log (
  id          INTEGER PRIMARY KEY,
  started_at  TEXT NOT NULL,
  finished_at TEXT,
  total       INTEGER NOT NULL DEFAULT 0,
  added       INTEGER NOT NULL DEFAULT 0,
  removed     INTEGER NOT NULL DEFAULT 0,
  trigger     TEXT NOT NULL DEFAULT 'manual',  -- manual | cron
  error       TEXT NOT NULL DEFAULT ''
);
