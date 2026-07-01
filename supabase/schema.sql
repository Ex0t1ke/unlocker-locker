-- TUMBLER — Supabase Schema
-- Run this in your Supabase SQL editor to set up the database.

-- ============== PLAYERS ==============
CREATE TABLE IF NOT EXISTS players (
  id BIGSERIAL PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_players_username ON players (username);

-- ============== RUNS ==============
CREATE TABLE IF NOT EXISTS runs (
  id BIGSERIAL PRIMARY KEY,
  player_id BIGINT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  score INTEGER NOT NULL CHECK (score >= 0),
  hits INTEGER NOT NULL DEFAULT 0 CHECK (hits >= 0),
  misses INTEGER NOT NULL DEFAULT 0 CHECK (misses >= 0),
  accuracy REAL NOT NULL DEFAULT 0 CHECK (accuracy >= 0 AND accuracy <= 100),
  session_id TEXT,
  room_code TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_runs_score ON runs (score DESC);
CREATE INDEX idx_runs_player_id ON runs (player_id);
CREATE INDEX idx_runs_room_code ON runs (room_code);
CREATE INDEX idx_runs_created_at ON runs (created_at DESC);

-- ============== ROOMS ==============
CREATE TABLE IF NOT EXISTS rooms (
  id BIGSERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  created_by TEXT NOT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_rooms_code ON rooms (code);
CREATE INDEX idx_rooms_active ON rooms (is_active);

-- ============== ROOM MEMBERS ==============
CREATE TABLE IF NOT EXISTS room_members (
  id BIGSERIAL PRIMARY KEY,
  room_id BIGINT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  player_id BIGINT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(room_id, player_id)
);

-- ============== VIEW: Global Leaderboard ==============
CREATE OR REPLACE VIEW leaderboard_global AS
SELECT
  p.username,
  MAX(r.score) AS best_score,
  COUNT(r.id) AS runs_count,
  MAX(r.created_at) AS last_played
FROM runs r
JOIN players p ON p.id = r.player_id
GROUP BY p.id, p.username
ORDER BY best_score DESC;

-- ============== VIEW: Room Leaderboard ==============
CREATE OR REPLACE VIEW leaderboard_room AS
SELECT
  p.username,
  r.room_code,
  MAX(r.score) AS best_score,
  COUNT(r.id) AS runs_count
FROM runs r
JOIN players p ON p.id = r.player_id
WHERE r.room_code IS NOT NULL
GROUP BY p.id, p.username, r.room_code
ORDER BY best_score DESC;

-- ============== ROW LEVEL SECURITY ==============
ALTER TABLE players ENABLE ROW LEVEL SECURITY;
ALTER TABLE runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE room_members ENABLE ROW LEVEL SECURITY;

-- Allow anonymous reads on leaderboard data
CREATE POLICY "Anyone can read players" ON players FOR SELECT USING (true);
CREATE POLICY "Anyone can insert players" ON players FOR INSERT WITH CHECK (true);
CREATE POLICY "Anyone can read runs" ON runs FOR SELECT USING (true);
CREATE POLICY "Anyone can insert runs" ON runs FOR INSERT WITH CHECK (true);
CREATE POLICY "Anyone can read rooms" ON rooms FOR SELECT USING (true);
CREATE POLICY "Anyone can insert rooms" ON rooms FOR INSERT WITH CHECK (true);
CREATE POLICY "Anyone can read room_members" ON room_members FOR SELECT USING (true);
CREATE POLICY "Anyone can insert room_members" ON room_members FOR INSERT WITH CHECK (true);

-- ============== HELPER FUNCTION: Get top scores for a room ==============
CREATE OR REPLACE FUNCTION get_room_leaderboard(room_code_param TEXT, max_count INTEGER DEFAULT 10)
RETURNS TABLE (
  username TEXT,
  score INTEGER,
  hits INTEGER,
  misses INTEGER,
  accuracy REAL,
  created_at TIMESTAMPTZ
) LANGUAGE sql AS $$
  SELECT
    p.username,
    r.score,
    r.hits,
    r.misses,
    r.accuracy,
    r.created_at
  FROM runs r
  JOIN players p ON p.id = r.player_id
  WHERE r.room_code = room_code_param
  ORDER BY r.score DESC
  LIMIT max_count;
$$;
