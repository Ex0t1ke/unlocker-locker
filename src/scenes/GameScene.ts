import Phaser from 'phaser';
import { GAME } from '../constants';
import { eventBus } from '../eventBus';
import { LockSystem } from '../systems/LockSystem';
import { TimerSystem } from '../systems/TimerSystem';
import { ScoreSystem } from '../systems/ScoreSystem';
import { ComboSystem } from '../systems/ComboSystem';
import { playHitSound, playBonusSound, playMissSound, playWarningSound } from '../audio';

export class GameScene extends Phaser.Scene {
  private lockSystem!: LockSystem;
  private timerSystem!: TimerSystem;
  private scoreSystem!: ScoreSystem;
  private comboSystem!: ComboSystem;
  private isPlaying: boolean = false;
  private hits: number = 0;
  private misses: number = 0;

  constructor() {
    super({ key: 'GameScene' });
  }

  create() {
    const cx = GAME.WIDTH / 2;
    const cy = GAME.HEIGHT / 2;

    // Init systems
    this.scoreSystem = new ScoreSystem();
    this.comboSystem = new ComboSystem();
    this.timerSystem = new TimerSystem();
    this.lockSystem = new LockSystem(this, {
      centerX: cx,
      centerY: cy,
      radius: GAME.CIRCLE_RADIUS,
      zoneWidth: GAME.ZONE_WIDTH,
    });

    this.isPlaying = false;
    this.hits = 0;
    this.misses = 0;

    eventBus.emit('scene:ready', 'game');

    // Input — single pointer handler
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (pointer.leftButtonDown()) {
        this.onPick();
      } else if (pointer.rightButtonDown()) {
        this.lockSystem.setSpeedBoost(true);
      }
    });
    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (pointer.rightButtonReleased()) {
        this.lockSystem.setSpeedBoost(false);
      }
    });

    this.input.keyboard?.on('keydown-SPACE', (e: KeyboardEvent) => {
      e.preventDefault();
      this.onPick();
    });
    this.input.keyboard?.on('keydown-SHIFT', (e: KeyboardEvent) => {
      e.preventDefault();
      this.lockSystem.setSpeedBoost(true);
    });
    this.input.keyboard?.on('keyup-SHIFT', () => {
      this.lockSystem.setSpeedBoost(false);
    });

    // Prevent context menu on canvas
    this.input.mouse?.disableContextMenu();

    // System events
    eventBus.on('timer:expired', this.onGameOver, this);
    eventBus.on('timer:warning', this.onTimerWarning, this);

    this.showScreen('game');
    this.resetHUD();

    // Brief delay before starting
    this.time.delayedCall(400, () => {
      this.isPlaying = true;
      this.timerSystem.start();
    });
  }

  private onPick() {
    if (!this.isPlaying) return;

    const result = this.lockSystem.tryPick();
    if (result === null) return; // lock block active

    if (result.hit) {
      this.hits++;
      const mult = this.comboSystem.getMultiplier();
      this.scoreSystem.addHit(mult);
      this.comboSystem.addHit();
      if (result.type === 'blue') {
        this.timerSystem.addTime(GAME.TIME_BONUS);
        playBonusSound();
        this.showTimeBonus();
      } else {
        playHitSound();
      }
    } else {
      this.misses++;
      this.comboSystem.miss();
      playMissSound();
    }
    this.updateHUD();
  }

  private showTimeBonus() {
    const el = document.getElementById('time-bonus');
    if (!el) return;
    el.textContent = `+${GAME.TIME_BONUS}s`;
    el.classList.remove('show');
    void el.offsetWidth; // force reflow to restart animation
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 1200);
  }

  private onTimerWarning() {
    playWarningSound();
    document.getElementById('hud-timer')?.classList.add('warning');
  }

  private onGameOver() {
    this.isPlaying = false;

    // Detach input to prevent late picks
    this.input.off('pointerdown');
    this.input.off('pointerup');
    this.input.keyboard?.off('keydown-SPACE');
    this.input.keyboard?.off('keydown-SHIFT');
    this.input.keyboard?.off('keyup-SHIFT');

    const total = this.hits + this.misses;
    const accuracy = total > 0 ? Math.round((this.hits / total) * 100) : 0;

    const result = {
      score: this.scoreSystem.getScore(),
      hits: this.hits,
      misses: this.misses,
      accuracy,
      maxCombo: this.comboSystem.getMaxCombo(),
      timePlayed: this.timerSystem.getElapsed(),
    };

    // Short delay for dramatic effect
    this.time.delayedCall(600, () => {
      this.scene.start('ResultScene', { result });
    });
  }

  private updateHUD() {
    const timerEl = document.getElementById('hud-timer');
    const scoreEl = document.getElementById('hud-score');
    const comboEl = document.getElementById('hud-combo');
    if (timerEl) timerEl.textContent = Math.ceil(this.timerSystem.getTimeLeft()).toString();
    if (scoreEl) scoreEl.textContent = this.scoreSystem.getScore().toLocaleString();
    if (comboEl) {
      const c = this.comboSystem.getCombo();
      const m = this.comboSystem.getMultiplier();
      comboEl.textContent = c > 1 ? `×${m.toFixed(1)} (${c})` : `×1`;
    }
  }

  private resetHUD() {
    document.getElementById('hud-timer')?.classList.remove('warning');
    const timerEl = document.getElementById('hud-timer');
    if (timerEl) timerEl.textContent = GAME.DURATION.toString();
    const scoreEl = document.getElementById('hud-score');
    if (scoreEl) scoreEl.textContent = '0';
    const comboEl = document.getElementById('hud-combo');
    if (comboEl) comboEl.textContent = '×1';
  }

  private showScreen(name: string) {
    document.querySelectorAll('.screen').forEach(el => el.classList.remove('active'));
    document.getElementById(`${name}-screen`)?.classList.add('active');
  }

  update(_time: number, delta: number) {
    const dt = delta / 1000;
    this.lockSystem.update(dt);
    if (this.isPlaying) {
      this.timerSystem.update(dt);
      this.updateHUD();
    }
  }

  shutdown() {
    eventBus.off('timer:expired', this.onGameOver, this);
    eventBus.off('timer:warning', this.onTimerWarning, this);
    this.lockSystem?.destroy();
  }
}
