-- 위드맘 오디오북 음원 앱 초기 스키마 (ERC 도서관리 앱과 무관)

CREATE TABLE branches (
  id          INTEGER PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE,            -- URL 용 (영문 소문자, 숫자, -)
  name        TEXT NOT NULL,
  areas       TEXT NOT NULL DEFAULT '[]',      -- 회원 구분 목록 JSON (예: ["의왕","과천"])
  active      INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE admins (
  id          INTEGER PRIMARY KEY,
  branch_id   INTEGER REFERENCES branches(id),  -- super 는 NULL
  role        TEXT NOT NULL CHECK (role IN ('super','manager')),
  login_id    TEXT NOT NULL UNIQUE,
  pw_hash     TEXT NOT NULL,
  name        TEXT NOT NULL DEFAULT '',
  active      INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_admins_branch ON admins(branch_id);

CREATE TABLE members (
  id            INTEGER PRIMARY KEY,
  branch_id     INTEGER NOT NULL REFERENCES branches(id),
  area          TEXT NOT NULL DEFAULT '',       -- 구분 (의왕/과천 등)
  name          TEXT NOT NULL,
  phone         TEXT NOT NULL DEFAULT '',
  initials      TEXT NOT NULL,
  pin_lookup    TEXT NOT NULL,                  -- HMAC(PIN_PEPPER, branch_id:PIN)
  pin_enc       TEXT NOT NULL,                  -- AES-GCM(PIN_ENC_KEY, PIN), 관리자 열람용
  memo          TEXT NOT NULL DEFAULT '',
  active        INTEGER NOT NULL DEFAULT 1,
  left_at       TEXT,
  last_login_at TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (branch_id, pin_lookup)
);
CREATE INDEX idx_members_branch ON members(branch_id, active, name);

CREATE TABLE sessions (
  id           INTEGER PRIMARY KEY,
  token_hash   TEXT NOT NULL UNIQUE,
  kind         TEXT NOT NULL CHECK (kind IN ('admin','member')),
  user_id      INTEGER NOT NULL,
  branch_id    INTEGER,                         -- 로그인한 지점 (super 는 NULL)
  revoked      TEXT NOT NULL DEFAULT '',        -- '' | 'replaced' | 'logout'
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at   TEXT NOT NULL
);
CREATE INDEX idx_sessions_user ON sessions(kind, user_id);
CREATE INDEX idx_sessions_expires ON sessions(expires_at);

CREATE TABLE login_attempts (
  key          TEXT PRIMARY KEY,
  count        INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 4단계 이후 사용
CREATE TABLE audio_files (
  id          INTEGER PRIMARY KEY,
  key         TEXT NOT NULL UNIQUE,             -- R2 키 (외부 노출 금지)
  track_id    TEXT NOT NULL UNIQUE,             -- 외부에 쓰는 불투명 id
  title       TEXT NOT NULL,
  norm_title  TEXT NOT NULL,
  search_text TEXT NOT NULL,
  part_no     INTEGER NOT NULL DEFAULT 0,
  size        INTEGER NOT NULL DEFAULT 0,
  uploaded_at TEXT,
  synced_at   TEXT,
  missing     INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_audio_norm ON audio_files(norm_title, part_no);

CREATE TABLE play_history (
  member_id      INTEGER NOT NULL,
  audio_id       INTEGER NOT NULL,
  position_sec   REAL NOT NULL DEFAULT 0,
  duration_sec   REAL NOT NULL DEFAULT 0,
  last_played_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (member_id, audio_id)
);
CREATE INDEX idx_history_recent ON play_history(member_id, last_played_at);

CREATE TABLE favorites (
  member_id  INTEGER NOT NULL,
  audio_id   INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (member_id, audio_id)
);

CREATE TABLE audit_log (
  id         INTEGER PRIMARY KEY,
  branch_id  INTEGER,
  actor_kind TEXT NOT NULL,
  actor_id   INTEGER,
  action     TEXT NOT NULL,
  target     TEXT NOT NULL DEFAULT '',
  detail     TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_audit_branch ON audit_log(branch_id, created_at);

-- 시작 지점: 의왕과천점 (회원 구분: 의왕/과천)
INSERT INTO branches (code, name, areas) VALUES ('uiwang-gwacheon', '의왕과천점', '["의왕","과천"]');
