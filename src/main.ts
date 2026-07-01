import Phaser from 'phaser';
import { GAME } from './constants';
import { eventBus } from './eventBus';
import { MenuScene } from './scenes/MenuScene';
import { GameScene } from './scenes/GameScene';
import { ResultScene } from './scenes/ResultScene';
import { getSupabase } from './services/supabase';
import { getLeaderboard, createRoom, joinRoom, leaveRoom, getCurrentRoomCode } from './services/leaderboardAPI';

// ============ Phaser Game Setup ============

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  width: GAME.WIDTH,
  height: GAME.HEIGHT,
  parent: 'phaser-container',
  backgroundColor: GAME.BG_COLOR,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [MenuScene, GameScene, ResultScene],
  input: {
    keyboard: true,
    mouse: true,
    touch: true,
  },
  physics: {
    default: 'arcade',
    arcade: { gravity: { x: 0, y: 0 }, debug: false },
  },
};

const game = new Phaser.Game(config);

// ============ DOM UI Integration ============

function getElement<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

// ---------- Screen Management ----------
function showScreen(name: string) {
  document.querySelectorAll('.screen').forEach(el => el.classList.remove('active'));
  const screen = document.getElementById(`${name}-screen`);
  if (screen) {
    screen.classList.add('active');
    // Re-trigger fade animation
    screen.classList.remove('fade-in');
    void screen.offsetWidth;
    screen.classList.add('fade-in');
  }
}

// Listen for game events to show/hide screens
eventBus.on('game:start', () => showScreen('game'));
eventBus.on('game:result', () => showScreen('result'));

// Scene-ready events from Phaser scenes
eventBus.on('scene:ready', (scene: string) => {
  if (scene === 'menu') showScreen('menu');
  if (scene === 'game') showScreen('game');
  if (scene === 'result') showScreen('result');
});

// ---------- Nickname Modal ----------
function ensureNickname(callback: () => void) {
  let nickname = localStorage.getItem('tumbler_username');
  if (nickname && nickname.trim().length > 0) {
    callback();
    return;
  }
  const modal = getElement('modal-nickname');
  const input = getElement<HTMLInputElement>('input-nickname');
  const error = getElement('nickname-error');
  const confirmBtn = getElement('btn-nickname-ok');

  modal.classList.add('active');
  input.value = '';
  error.textContent = '';
  input.focus();

  const doConfirm = () => {
    const val = input.value.trim();
    if (val.length < 2) {
      error.textContent = 'Alias must be at least 2 characters';
      return;
    }
    if (val.length > 20) {
      error.textContent = 'Alias too long (max 20)';
      return;
    }
    localStorage.setItem('tumbler_username', val);
    modal.classList.remove('active');
    callback();
  };

  confirmBtn.onclick = doConfirm;
  input.onkeydown = (e) => { if (e.key === 'Enter') doConfirm(); };
}

// ---------- Play Button ----------
function startGame() {
  ensureNickname(() => {
    showScreen('game');
    try { game.scene.stop('MenuScene'); } catch { /* already stopped */ }
    if (!game.scene.isActive('GameScene')) {
      game.scene.start('GameScene');
    } else {
      game.scene.stop('GameScene');
      game.scene.start('GameScene');
    }
  });
}

getElement('btn-play').addEventListener('click', startGame);

// Menu keyboard shortcuts (global, not scene-bound)
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    const menuScreen = document.getElementById('menu-screen');
    if (menuScreen?.classList.contains('active')) {
      e.preventDefault();
      startGame();
    }
  }
});

// ---------- Connection Status ----------
async function checkConnection() {
  const sb = getSupabase();
  const status = getElement('connection-status');
  if (sb) {
    try {
      const { error } = await sb.from('players').select('id', { count: 'exact', head: true }).limit(1);
      status.textContent = error ? 'offline (local)' : 'online';
      status.className = error ? 'offline' : 'online';
    } catch {
      status.textContent = 'offline (local)';
      status.className = 'offline';
    }
  } else {
    status.textContent = 'offline (no .env)';
    status.className = 'offline';
  }
}
checkConnection();

// ---------- Leaderboard Rendering ----------
async function refreshLeaderboard(roomCode?: string) {
  const container = getElement('lb-list');
  const data = await getLeaderboard(roomCode);
  const username = localStorage.getItem('tumbler_username');

  if (data.length === 0) {
    container.innerHTML = '<div class="lb-empty">No scores yet. Be the first!</div>';
    return;
  }

  container.innerHTML = data.slice(0, GAME.LB_MAX_ENTRIES).map((entry, i) => {
    const rankClass = i === 0 ? 'top-1' : i === 1 ? 'top-2' : i === 2 ? 'top-3' : '';
    const isCurrent = entry.username === username ? 'current-player' : '';
    return `
      <div class="lb-entry ${rankClass} ${isCurrent}">
        <span class="rank">${i + 1}</span>
        <span class="name">${escapeHtml(entry.username)}</span>
        <span class="score">${entry.score.toLocaleString()}</span>
      </div>
    `;
  }).join('');
}

function escapeHtml(str: string): string {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// LB tabs
document.querySelectorAll('.lb-tab').forEach(tab => {
  tab.addEventListener('click', async () => {
    document.querySelectorAll('.lb-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    const mode = tab.getAttribute('data-lb');
    if (mode === 'room') {
      const code = getCurrentRoomCode();
      if (code) await refreshLeaderboard(code);
      else {
        getElement('lb-list').innerHTML = '<div class="lb-empty">Join a room to see room leaderboard</div>';
      }
    } else {
      await refreshLeaderboard();
    }
  });
});

// Initial load
setTimeout(() => refreshLeaderboard(), 500);

// Refresh every 15 seconds
setInterval(() => {
  const active = document.querySelector('.lb-tab.active');
  const mode = active?.getAttribute('data-lb');
  if (mode === 'room') {
    const code = getCurrentRoomCode();
    if (code) refreshLeaderboard(code);
  } else {
    refreshLeaderboard();
  }
}, 15000);

// ---------- Room Management ----------
getElement('btn-create-room').addEventListener('click', () => {
  ensureNickname(async () => {
    const username = localStorage.getItem('tumbler_username') || 'Player';
    const code = await createRoom(username);
    if (code) {
      const display = getElement('room-display-code');
      display.textContent = code;
      getElement('room-player-list').innerHTML = `<div class="room-player-entry"><span>${escapeHtml(username)} (you)</span><span>👑</span></div>`;
      getElement('modal-room-display').classList.add('active');
      // Switch to room tab
      document.querySelector('.lb-tab[data-lb="room"]')?.classList.add('active');
      document.querySelector('.lb-tab[data-lb="global"]')?.classList.remove('active');
      refreshLeaderboard(code);
    } else {
      getElement('room-error').textContent = 'Failed to create room';
      getElement('modal-room').classList.add('active');
    }
  });
});

getElement('btn-join-room').addEventListener('click', () => {
  getElement<HTMLInputElement>('input-room-code').value = '';
  getElement('room-error').textContent = '';
  getElement('modal-room').classList.add('active');
  setTimeout(() => getElement<HTMLInputElement>('input-room-code').focus(), 100);
});

getElement('btn-room-join').addEventListener('click', async () => {
  const code = getElement<HTMLInputElement>('input-room-code').value.trim().toUpperCase();
  if (code.length < 3) {
    getElement('room-error').textContent = 'Invalid code';
    return;
  }
  const username = localStorage.getItem('tumbler_username') || 'Player';
  const ok = await joinRoom(code, username);
  if (ok) {
    getElement('modal-room').classList.remove('active');
    document.querySelector('.lb-tab[data-lb="room"]')?.classList.add('active');
    document.querySelector('.lb-tab[data-lb="global"]')?.classList.remove('active');
    refreshLeaderboard(code);
  } else {
    getElement('room-error').textContent = 'Room not found or full';
  }
});

getElement('btn-room-cancel').addEventListener('click', () => {
  getElement('modal-room').classList.remove('active');
});

getElement('btn-room-leave').addEventListener('click', () => {
  leaveRoom();
  getElement('modal-room-display').classList.remove('active');
  document.querySelector('.lb-tab[data-lb="global"]')?.classList.add('active');
  document.querySelector('.lb-tab[data-lb="room"]')?.classList.remove('active');
  refreshLeaderboard();
});

getElement('btn-room-close').addEventListener('click', () => {
  getElement('modal-room-display').classList.remove('active');
});

// Keyboard shortcut for room input
getElement<HTMLInputElement>('input-room-code').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') getElement('btn-room-join').click();
});

// ---------- Handle scene transitions from Phaser scenes ----------
// These scenes manage their own screen visibility, but we need
// to reset when going back to menu from result
eventBus.on('scene:change', (scene: string) => {
  if (scene === 'MenuScene') showScreen('menu');
});

// ---------- Prevent context menu on right-click ----------
document.addEventListener('contextmenu', (e) => {
  if (e.target instanceof HTMLCanvasElement) e.preventDefault();
});

// Console easter egg
console.log('%c🔓 TUMBLER v1.0', 'font-size:24px; font-weight:bold; color:#ffd700;');
console.log('%cA lockpicking timing game — play fair!', 'font-size:12px; color:#606080;');
