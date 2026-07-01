import Phaser from 'phaser';
import { GAME } from '../constants';
import { eventBus } from '../eventBus';
import { getLeaderboard, submitScore } from '../services/leaderboardAPI';
import { playGameOverSound } from '../audio';

interface GameResult {
  score: number;
  hits: number;
  misses: number;
  accuracy: number;
  maxCombo: number;
  timePlayed: number;
}

export class ResultScene extends Phaser.Scene {
  private graphics!: Phaser.GameObjects.Graphics;
  private particles: Array<{
    x: number; y: number; vx: number; vy: number;
    life: number; maxLife: number; color: number; size: number;
  }> = [];
  private result!: GameResult;
  private submitted = false;

  constructor() {
    super({ key: 'ResultScene' });
  }

  init(data: { result: GameResult }) {
    this.result = data.result;
    this.submitted = false;
  }

  create() {
    this.graphics = this.add.graphics();

    // Celebration particles
    for (let i = 0; i < 40; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 50 + Math.random() * 150;
      this.particles.push({
        x: GAME.WIDTH / 2,
        y: GAME.HEIGHT / 2,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 100,
        life: 2000 + Math.random() * 2000,
        maxLife: 2000 + Math.random() * 2000,
        color: Math.random() < 0.5 ? GAME.GOLD_COLOR : GAME.CALM_COLOR,
        size: 2 + Math.random() * 3,
      });
    }

    playGameOverSound();

    // Show result screen
    this.showScreen('result');

    // Update DOM
    const formatScore = (n: number) => n.toLocaleString();
    document.getElementById('result-score')!.textContent = formatScore(this.result.score);

    // Animate score counting
    this.animateScore(0, this.result.score);

    document.getElementById('result-hits')!.textContent = this.result.hits.toString();
    document.getElementById('result-misses')!.textContent = this.result.misses.toString();
    document.getElementById('result-accuracy')!.textContent = `${this.result.accuracy}%`;
    document.getElementById('result-combo')!.textContent = `×${this.result.maxCombo.toFixed(0)}`;

    // Rewards
    const rewardsEl = document.getElementById('result-rewards');
    if (rewardsEl) {
      const nodes = rewardsEl.querySelectorAll('.result-reward');
      nodes.forEach((node, i) => {
        node.classList.toggle('unlocked', this.result.score >= GAME.REWARD_THRESHOLDS[i]);
      });
    }

    // High score check and submit
    const username = localStorage.getItem('tumbler_username') || 'Player';
    submitScore(
      {
        username,
        score: this.result.score,
        hits: this.result.hits,
        misses: this.result.misses,
        accuracy: this.result.accuracy,
      },
      this.result.timePlayed,
    ).then(({ isHighScore }) => {
      const el = document.getElementById('result-highscore');
      if (el && isHighScore && this.result.score > 0) {
        el.classList.add('show');
      }
    });

    // Buttons
    document.getElementById('btn-retry')?.addEventListener('click', () => this.retry());
    document.getElementById('btn-leaderboard')?.addEventListener('click', () => this.goToMenu());
    document.getElementById('btn-menu')?.addEventListener('click', () => this.goToMenu());

    // Keyboard shortcuts
    this.input.keyboard?.on('keydown-SPACE', (e: KeyboardEvent) => { e.preventDefault(); this.retry(); });
    this.input.keyboard?.on('keydown-ENTER', () => this.retry());
    this.input.keyboard?.on('keydown-ESC', () => this.goToMenu());
  }

  private animateScore(start: number, end: number) {
    const el = document.getElementById('result-score');
    if (!el) return;
    const duration = 1000;
    const startTime = Date.now();
    const tick = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
      const current = Math.round(start + (end - start) * eased);
      el.textContent = current.toLocaleString();
      if (progress < 1) requestAnimationFrame(tick);
    };
    tick();
  }

  private retry() {
    this.particles = [];
    this.graphics.clear();
    eventBus.emit('game:retry');
    this.scene.start('GameScene');
  }

  private goToMenu() {
    this.particles = [];
    this.graphics.clear();
    this.scene.start('MenuScene');
  }

  private showScreen(name: string) {
    document.querySelectorAll('.screen').forEach(el => el.classList.remove('active'));
    document.getElementById(`${name}-screen`)?.classList.add('active');
  }

  update(_time: number, delta: number) {
    const dt = delta / 1000;
    const g = this.graphics;
    g.clear();

    // Particle effect background
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.98;
      p.vy *= 0.98;
      p.vy += 60 * dt;
      p.life -= dt * 1000;
      const a = Math.max(0, p.life / p.maxLife);
      g.fillStyle(p.color, a * 0.6);
      g.fillCircle(p.x, p.y, p.size * a);
    }
    this.particles = this.particles.filter(p => p.life > 0);
  }
}
