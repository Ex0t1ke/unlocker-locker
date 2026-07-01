import { GAME } from '../constants';
import { v4 } from '../utils/uuid';
import { ScoreSystem } from '../systems/ScoreSystem';

/**
 * Client-side anti-cheat helpers.
 * Generates session validation data that the server (or local fallback) can verify.
 */

export interface SessionProof {
  sessionId: string;
  startTime: number;
  elapsed: number;
  score: number;
  hits: number;
  misses: number;
  token: string;
}

/** Generate a simple session proof for a run. */
export function createSessionProof(
  score: number,
  hits: number,
  misses: number,
  elapsed: number,
): SessionProof {
  const sessionId = getOrCreateSessionId();
  const payload = `${sessionId}:${score}:${hits}:${misses}:${Math.round(elapsed)}:tumbler2024`;
  // Simple hash-like token (not cryptographically secure — just a deterrent)
  let token = 0;
  for (let i = 0; i < payload.length; i++) {
    token = ((token << 5) - token) + payload.charCodeAt(i);
    token = token & token;
  }
  return {
    sessionId,
    startTime: Date.now() - Math.round(elapsed * 1000),
    elapsed,
    score,
    hits,
    misses,
    token: token.toString(36),
  };
}

/** Basic validation of a session proof. */
export function validateSessionProof(proof: SessionProof): { valid: boolean; reason?: string } {
  // Check max theoretical score
  const maxScore = ScoreSystem.getTheoreticalMax();
  if (proof.score > maxScore) {
    return { valid: false, reason: `Score ${proof.score} exceeds theoretical max ${maxScore}` };
  }
  // Check time bounds (allow some slack)
  const now = Date.now();
  const actualElapsed = (now - proof.startTime) / 1000;
  if (actualElapsed < 0 || actualElapsed > GAME.DURATION + 10) {
    return { valid: false, reason: `Time bounds violated: ${actualElapsed.toFixed(1)}s` };
  }
  // Verify token
  const payload = `${proof.sessionId}:${proof.score}:${proof.hits}:${proof.misses}:${Math.round(proof.elapsed)}:tumbler2024`;
  let expected = 0;
  for (let i = 0; i < payload.length; i++) {
    expected = ((expected << 5) - expected) + payload.charCodeAt(i);
    expected = expected & expected;
  }
  if (proof.token !== expected.toString(36)) {
    return { valid: false, reason: 'Token mismatch' };
  }
  return { valid: true };
}

function getOrCreateSessionId(): string {
  let id = localStorage.getItem('tumbler_session_id');
  if (!id) {
    id = `${Date.now().toString(36)}-${v4().slice(0, 8)}`;
    localStorage.setItem('tumbler_session_id', id);
  }
  return id;
}
