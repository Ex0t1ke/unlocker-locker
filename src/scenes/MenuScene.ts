import Phaser from 'phaser';
import { GAME } from '../constants';
import { eventBus } from '../eventBus';

/**
 * MenuScene — renders animated background beneath the DOM menu.
 * Pure visual scene; all input is handled in main.ts.
 */
export class MenuScene extends Phaser.Scene {
  private dots: Array<{ x: number; y: number; vx: number; vy: number; size: number; alpha: number }> = [];
  private graphics!: Phaser.GameObjects.Graphics;
  private timeAccum = 0;

  constructor() {
    super({ key: 'MenuScene' });
  }

  create() {
    // Signal that menu scene is active (for screen switching)
    eventBus.emit('scene:ready', 'menu');
    this.dots = [];
    for (let i = 0; i < 60; i++) {
      this.dots.push({
        x: Math.random() * GAME.WIDTH,
        y: Math.random() * GAME.HEIGHT,
        vx: (Math.random() - 0.5) * 20,
        vy: (Math.random() - 0.5) * 20,
        size: 1 + Math.random() * 2,
        alpha: 0.2 + Math.random() * 0.4,
      });
    }

    this.graphics = this.add.graphics();
  }

  update(_time: number, delta: number) {
    const dt = delta / 1000;
    this.timeAccum += dt;
    const g = this.graphics;
    g.clear();

    // Faint grid
    g.lineStyle(1, 0x1a1a3a, 0.15);
    for (let x = 0; x < GAME.WIDTH; x += 60) {
      g.lineBetween(x, 0, x, GAME.HEIGHT);
    }
    for (let y = 0; y < GAME.HEIGHT; y += 60) {
      g.lineBetween(0, y, GAME.WIDTH, y);
    }

    // Center glow pulse
    const pulse = 0.03 + Math.sin(this.timeAccum * 0.5) * 0.02;
    g.fillStyle(0x00f0ff, pulse);
    g.fillCircle(GAME.WIDTH / 2, GAME.HEIGHT / 2, 250);

    // Animated dots
    for (const dot of this.dots) {
      dot.x += dot.vx * dt;
      dot.y += dot.vy * dt;
      if (dot.x < 0) dot.x = GAME.WIDTH;
      if (dot.x > GAME.WIDTH) dot.x = 0;
      if (dot.y < 0) dot.y = GAME.HEIGHT;
      if (dot.y > GAME.HEIGHT) dot.y = 0;

      g.fillStyle(0xffffff, dot.alpha);
      g.fillCircle(dot.x, dot.y, dot.size);
    }
  }
}
