import { GAME } from '../constants';
import { getSupabase } from './supabase';
import { createSessionProof, validateSessionProof, type SessionProof } from './antiCheat';
import { v4 } from '../utils/uuid';

export interface RunRecord {
  id?: number;
  username: string;
  score: number;
  hits: number;
  misses: number;
  accuracy: number;
  session_id?: string;
  room_code?: string | null;
  created_at?: string;
}

/** Score submitted via local fallback. */
interface LocalEntry extends RunRecord {
  timestamp: number;
}

// ============ LocalStorage Helpers ============

function getLocalLeaderboard(): LocalEntry[] {
  try {
    return JSON.parse(localStorage.getItem('tumbler_lb') || '[]');
  } catch { return []; }
}

function setLocalLeaderboard(entries: LocalEntry[]) {
  localStorage.setItem('tumbler_lb', JSON.stringify(entries.slice(0, GAME.LB_MAX_ENTRIES)));
}

// ============ Server (Supabase) Operations ============

async function submitToSupabase(record: RunRecord): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) return false;
  try {
    // Upsert player
    const { data: existing } = await sb.from('players').select('id').eq('username', record.username).maybeSingle();
    let playerId: number;
    if (existing) {
      playerId = existing.id;
    } else {
      const { data: newPlayer } = await sb.from('players').insert({ username: record.username }).select('id').single();
      if (!newPlayer) return false;
      playerId = newPlayer.id;
    }
    // Insert run
    const { error } = await sb.from('runs').insert({
      player_id: playerId,
      score: record.score,
      hits: record.hits,
      misses: record.misses,
      accuracy: record.accuracy,
      session_id: record.session_id,
      room_code: record.room_code || null,
    });
    if (error) {
      console.warn('[leaderboard] Supabase insert error:', error.message);
      return false;
    }
    return true;
  } catch (e) {
    console.warn('[leaderboard] Supabase submit error:', e);
    return false;
  }
}

async function getTopFromSupabase(limit: number = GAME.LB_MAX_ENTRIES): Promise<RunRecord[]> {
  const sb = getSupabase();
  if (!sb) return [];
  try {
    const { data, error } = await sb
      .from('runs')
      .select('score, hits, misses, accuracy, created_at, players ( username )')
      .order('score', { ascending: false })
      .limit(limit);
    if (error) {
      console.warn('[leaderboard] Supabase fetch error:', error.message);
      return [];
    }
    return (data || []).map((r: any) => ({
      username: r.players?.username || '???',
      score: r.score,
      hits: r.hits,
      misses: r.misses,
      accuracy: r.accuracy,
      created_at: r.created_at,
    }));
  } catch (e) {
    console.warn('[leaderboard] Supabase fetch error:', e);
    return [];
  }
}

async function getTopFromSupabaseByRoom(roomCode: string, limit: number = 10): Promise<RunRecord[]> {
  const sb = getSupabase();
  if (!sb) return [];
  try {
    const { data, error } = await sb
      .from('runs')
      .select('score, hits, misses, accuracy, created_at, players ( username )')
      .eq('room_code', roomCode)
      .order('score', { ascending: false })
      .limit(limit);
    if (error) {
      console.warn('[leaderboard] Supabase room fetch error:', error.message);
      return [];
    }
    return (data || []).map((r: any) => ({
      username: r.players?.username || '???',
      score: r.score,
      hits: r.hits,
      misses: r.misses,
      accuracy: r.accuracy,
      created_at: r.created_at,
    }));
  } catch (e) {
    console.warn('[leaderboard] Supabase room fetch error:', e);
    return [];
  }
}

// ============ Public API ============

export async function submitScore(
  record: RunRecord,
  elapsed: number,
): Promise<{ ok: boolean; isHighScore?: boolean }> {
  const proof = createSessionProof(record.score, record.hits, record.misses, elapsed);
  record.session_id = proof.sessionId;

  // Local fallback
  const local = getLocalLeaderboard();
  const existing = local.find(e => e.username === record.username);
  const isHighScore = !existing || record.score > existing.score;

  if (isHighScore) {
    const entry: LocalEntry = {
      username: record.username,
      score: record.score,
      hits: record.hits,
      misses: record.misses,
      accuracy: record.accuracy,
      timestamp: Date.now(),
    };
    const updated = existing
      ? local.map(e => e.username === record.username ? entry : e)
      : [...local, entry];
    updated.sort((a, b) => b.score - a.score);
    setLocalLeaderboard(updated);
  }

  // Try Supabase submission silently
  submitToSupabase(record).catch(() => {});

  return { ok: true, isHighScore };
}

export async function getLeaderboard(
  roomCode?: string,
): Promise<RunRecord[]> {
  // Try Supabase first
  if (roomCode) {
    const serverData = await getTopFromSupabaseByRoom(roomCode);
    if (serverData.length > 0) return serverData;
  } else {
    const serverData = await getTopFromSupabase();
    if (serverData.length > 0) return serverData;
  }
  // Fallback to local
  return getLocalLeaderboard().slice(0, GAME.LB_MAX_ENTRIES);
}

// ============ Room management ============

export async function createRoom(username: string): Promise<string | null> {
  const sb = getSupabase();
  if (!sb) {
    // Local room simulation
    const code = generateRoomCode();
    const rooms = JSON.parse(localStorage.getItem('tumbler_rooms') || '{}');
    rooms[code] = { host: username, players: [username], created: Date.now() };
    localStorage.setItem('tumbler_rooms', JSON.stringify(rooms));
    localStorage.setItem('tumbler_current_room', code);
    return code;
  }
  try {
    const code = generateRoomCode();
    const { error } = await sb.from('rooms').insert({
      code,
      created_by: username,
      is_active: true,
    });
    if (error) {
      console.warn('[room] Supabase create error:', error.message);
      return null;
    }
    localStorage.setItem('tumbler_current_room', code);
    return code;
  } catch (e) {
    console.warn('[room] Create error:', e);
    return null;
  }
}

export async function joinRoom(code: string, username: string): Promise<boolean> {
  if (code.length < 3) return false;
  const sb = getSupabase();
  if (!sb) {
    // Local simulation
    const rooms = JSON.parse(localStorage.getItem('tumbler_rooms') || '{}');
    const room = rooms[code.toUpperCase()];
    if (!room) return false;
    if (!room.players.includes(username)) room.players.push(username);
    localStorage.setItem('tumbler_rooms', JSON.stringify(rooms));
    localStorage.setItem('tumbler_current_room', code.toUpperCase());
    return true;
  }
  try {
    const ucCode = code.toUpperCase();
    const { data: room } = await sb.from('rooms').select('id').eq('code', ucCode).eq('is_active', true).maybeSingle();
    if (!room) return false;
    // Could insert into room_members here
    localStorage.setItem('tumbler_current_room', ucCode);
    return true;
  } catch (e) {
    console.warn('[room] Join error:', e);
    return false;
  }
}

export function leaveRoom() {
  localStorage.removeItem('tumbler_current_room');
}

export function getCurrentRoomCode(): string | null {
  return localStorage.getItem('tumbler_current_room');
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < GAME.ROOM_CODE_LENGTH; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}
