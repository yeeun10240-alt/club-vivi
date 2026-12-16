-- 이미 예전 schema.sql로 테이블을 만든 D1 데이터베이스에서만 한 번 실행하세요.
-- (새로 만드는 경우에는 schema.sql만 실행하면 됩니다.)
ALTER TABLE posts ADD COLUMN pw_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE posts ADD COLUMN updated_at TEXT;
ALTER TABLE replies ADD COLUMN pw_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE replies ADD COLUMN updated_at TEXT;
