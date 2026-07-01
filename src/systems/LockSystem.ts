import Phaser from 'phaser';
import { GAME } from '../constants';

export interface HitZone {
  startAngle: number;
  endAngle: number;
  type: 'gold' | 'blue';
}

export interface LockConfig {
  centerX: number;
  centerY: number;
  radius: number;
  zoneWidth: number;
}

export class LockSystem {
  private config: LockConfig;
  private needleAngle: number = -Math.PI / 2;
  private speed: number;
  private zone: HitZone;
  private zoneSize: number;
  private hits: number = 0;
  private blocked: boolean = false;
  private blockTimer: number = 0;
  private speedBoost: boolean = false;
  private flashAlpha: number = 0;
  private flashColor: number = 0;
  private shakeOffset: { x: number; y: number } = { x: 0, y: 0 };
  private shakeTimer: number = 0;

  // Visual
  private graphics: Phaser.GameObjects.Graphics;
  private scene: Phaser.Scene;

  // Particle-like spark textures
  private particles: Array<{
    x: number; y: number; vx: number; vy: number;
    life: number; maxLife: number; color: number; size: number;
  }> = [];

  constructor(scene: Phaser.Scene, config: LockConfig) {
    this.scene = scene;
    this.config = config;
    this.speed = GAME.BASE_NEEDLE_SPEED;
    this.zoneSize = GAME.BASE_ZONE_SIZE;
    this.graphics = scene.add.graphics();
    this.zone = this.generateZone();
  }

  private generateZone(): HitZone {
    const isBlue = Math.random() < GAME.BLUE_ZONE_CHANCE;
    const angle = Math.random() * Math.PI * 2;
    return {
      startAngle: angle - this.zoneSize / 2,
      endAngle: angle + this.zoneSize / 2,
      type: isBlue ? 'blue' : 'gold',
    };
  }

  /** Normalize angle to [0, 2π). */
  private normalizeAngle(a: number): number {
    a = a % (Math.PI * 2);
    if (a < 0) a += Math.PI * 2;
    return a;
  }

  /** Check if needle angle is within the zone. */
  private isInZone(): boolean {
    let needle = this.normalizeAngle(this.needleAngle);
    let start = this.normalizeAngle(this.zone.startAngle);
    let end = this.normalizeAngle(this.zone.endAngle);
    // Handle wrap-around
    if (end < start) {
      return needle >= start || needle <= end;
    }
    return needle >= start && needle <= end;
  }

  /** Try to pick the lock. Returns false if blocked. */
  tryPick(): { hit: boolean; type?: 'gold' | 'blue' } | null {
    if (this.blocked) return null;
    if (this.isInZone()) {
      const type = this.zone.type;
      this.onHit(type);
      return { hit: true, type };
    }
    this.onMiss();
    return { hit: false };
  }

  private onHit(type: 'gold' | 'blue') {
    this.hits++;
    this.zoneSize = Math.max(
      GAME.MIN_ZONE_SIZE,
      this.zoneSize * GAME.ZONE_SHRINK_FACTOR
    );
    this.speed += GAME.NEEDLE_SPEED_INCREMENT;
    this.zone = this.generateZone();
    this.flashColor = type === 'blue' ? GAME.CALM_COLOR : GAME.GOLD_COLOR;
    this.flashAlpha = 0.4;

    // Spawn particles
    const c = this.config;
    const tipX = c.centerX + Math.cos(this.needleAngle) * c.radius;
    const tipY = c.centerY + Math.sin(this.needleAngle) * c.radius;
    const count = type === 'blue' ? 25 : 16;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 80 + Math.random() * 200;
      this.particles.push({
        x: tipX, y: tipY,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 400 + Math.random() * 300,
        maxLife: 400 + Math.random() * 300,
        color: type === 'blue' ? GAME.CALM_COLOR : GAME.GOLD_COLOR,
        size: 2 + Math.random() * 3,
      });
    }
  }

  private onMiss() {
    this.blocked = true;
    this.blockTimer = GAME.LOCK_BLOCK_DURATION;
    this.flashColor = GAME.RED_COLOR;
    this.flashAlpha = 0.35;
    // Shake
    this.shakeTimer = 300;

    // Spawn red particles
    const c = this.config;
    const tipX = c.centerX + Math.cos(this.needleAngle) * c.radius;
    const tipY = c.centerY + Math.sin(this.needleAngle) * c.radius;
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 60 + Math.random() * 150;
      this.particles.push({
        x: tipX, y: tipY,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 300 + Math.random() * 200,
        maxLife: 300 + Math.random() * 200,
        color: GAME.RED_COLOR,
        size: 2 + Math.random() * 2,
      });
    }
  }

  setSpeedBoost(active: boolean) {
    this.speedBoost = active;
  }

  update(dt: number) {
    // Needle rotation
    const currentSpeed = this.speed * (this.speedBoost ? GAME.SPEED_BOOST_MULTIPLIER : 1);
    this.needleAngle += currentSpeed * dt;
    this.needleAngle = this.normalizeAngle(this.needleAngle);

    // Block timer
    if (this.blocked) {
      this.blockTimer -= dt * 1000;
      if (this.blockTimer <= 0) {
        this.blocked = false;
        this.blockTimer = 0;
      }
    }

    // Flash decay
    if (this.flashAlpha > 0) {
      this.flashAlpha -= dt * 2;
      if (this.flashAlpha < 0) this.flashAlpha = 0;
    }

    // Shake decay
    if (this.shakeTimer > 0) {
      this.shakeTimer -= dt * 1000;
      this.shakeOffset.x = (Math.random() - 0.5) * 8 * (this.shakeTimer / 300);
      this.shakeOffset.y = (Math.random() - 0.5) * 8 * (this.shakeTimer / 300);
    } else {
      this.shakeOffset.x = 0;
      this.shakeOffset.y = 0;
    }

    // Update particles
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.vy += 200 * dt; // gravity
      p.life -= dt * 1000;
    }
    this.particles = this.particles.filter(p => p.life > 0);

    this.draw();
  }

  private draw() {
    const g = this.graphics;
    g.clear();
    const c = this.config;
    const cx = c.centerX + this.shakeOffset.x;
    const cy = c.centerY + this.shakeOffset.y;
    const r = c.radius;

    // Apply flash overlay
    if (this.flashAlpha > 0) {
      g.fillStyle(this.flashColor, this.flashAlpha * 0.3);
      g.fillRect(0, 0, GAME.WIDTH, GAME.HEIGHT);
    }

    // Outer ring
    g.lineStyle(2, 0x2a2a5a, 0.6);
    g.strokeCircle(cx, cy, r + 14);
    g.lineStyle(1, 0x1a1a3a, 0.4);
    g.strokeCircle(cx, cy, r + 18);
    g.lineStyle(1, 0x1a1a3a, 0.4);
    g.strokeCircle(cx, cy, r + 22);

    // Inner glow
    g.lineStyle(1, 0x1a1a3a, 0.3);
    g.strokeCircle(cx, cy, r - 6);

    // Tick marks every 10 degrees
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2 - Math.PI / 2;
      const isMajor = i % 3 === 0;
      const innerR = isMajor ? r - 14 : r - 8;
      const outerR = r + 2;
      g.lineStyle(isMajor ? 1.5 : 0.5, isMajor ? 0x444488 : 0x2a2a5a, 0.5);
      g.lineBetween(
        cx + Math.cos(a) * innerR, cy + Math.sin(a) * innerR,
        cx + Math.cos(a) * outerR, cy + Math.sin(a) * outerR
      );
    }

    // Draw hit zone
    this.drawZone(g, cx, cy, r);

    // Draw needle
    this.drawNeedle(g, cx, cy, r);

    // Draw particles
    this.drawParticles(g);

    // Block indicator (lock icon overlay)
    if (this.blocked) {
      g.fillStyle(0xff2244, 0.15);
      g.fillCircle(cx, cy, r * 0.35);
      g.lineStyle(3, 0xff2244, 0.7);
      g.strokeCircle(cx, cy, r * 0.35);
      // Draw a simple lock symbol (stylized)
      g.lineStyle(3, 0xff2244, 0.8);
      g.strokeRect(cx - 16, cy - 6, 32, 22);
      g.lineStyle(3, 0xff2244, 0.8);
      g.beginPath();
      g.arc(cx, cy - 8, 12, Math.PI, 0, false);
      g.strokePath();
    }
  }

  private drawZone(g: Phaser.GameObjects.Graphics, cx: number, cy: number, r: number) {
    const z = this.zone;
    const zWidth = GAME.ZONE_WIDTH;
    const outerR = r;
    const innerR = r - zWidth;

    // Tightness: 0 at base size, 1 at minimum size — makes small zones glow brighter
    const tightness = Math.min(1, Math.max(0,
      1 - (this.zoneSize - GAME.MIN_ZONE_SIZE) / (GAME.BASE_ZONE_SIZE - GAME.MIN_ZONE_SIZE)
    ));

    const glowColor = z.type === 'blue' ? GAME.CALM_COLOR : GAME.GOLD_COLOR;
    const glowAlpha = 0.08 + tightness * 0.20;
    const fillAlpha = 0.35 + tightness * 0.45;
    const borderAlpha = 0.6 + tightness * 0.4;
    const borderWidth = 1 + tightness * 2;

    // Glow behind zone
    g.fillStyle(glowColor, glowAlpha);
    g.beginPath();
    g.arc(cx, cy, outerR + 4, z.startAngle, z.endAngle, false);
    g.arc(cx, cy, innerR - 4, z.endAngle, z.startAngle, true);
    g.closePath();
    g.fillPath();

    // Zone arc fill
    g.fillStyle(glowColor, fillAlpha);
    g.beginPath();
    g.arc(cx, cy, outerR, z.startAngle, z.endAngle, false);
    g.arc(cx, cy, innerR, z.endAngle, z.startAngle, true);
    g.closePath();
    g.fillPath();

    // Zone border
    g.lineStyle(borderWidth, glowColor, borderAlpha);
    g.beginPath();
    g.arc(cx, cy, outerR, z.startAngle, z.endAngle, false);
    g.strokePath();
    g.beginPath();
    g.arc(cx, cy, innerR, z.startAngle, z.endAngle, false);
    g.strokePath();

    // End caps
    for (const angle of [z.startAngle, z.endAngle]) {
      g.lineBetween(
        cx + Math.cos(angle) * innerR, cy + Math.sin(angle) * innerR,
        cx + Math.cos(angle) * outerR, cy + Math.sin(angle) * outerR
      );
    }

    // For very tight zones — add pulsing inner highlight
    if (tightness > 0.5) {
      const pulse = 0.15 + Math.sin(this.scene.time.now * 0.006) * 0.1;
      g.fillStyle(glowColor, pulse * tightness);
      g.beginPath();
      g.arc(cx, cy, (outerR + innerR) / 2, z.startAngle, z.endAngle, false);
      g.arc(cx, cy, (outerR + innerR) / 2 - 3, z.endAngle, z.startAngle, true);
      g.closePath();
      g.fillPath();
    }
  }

  private drawNeedle(g: Phaser.GameObjects.Graphics, cx: number, cy: number, r: number) {
    const angle = this.needleAngle;
    const tipX = cx + Math.cos(angle) * r;
    const tipY = cy + Math.sin(angle) * r;
    const baseX = cx + Math.cos(angle + Math.PI) * r * 0.15;
    const baseY = cy + Math.sin(angle + Math.PI) * r * 0.15;

    // Glow trail
    const trailLen = 8;
    for (let i = 1; i <= trailLen; i++) {
      const a = angle - i * 0.02 * (this.speedBoost ? 3 : 1);
      const tx = cx + Math.cos(a) * r;
      const ty = cy + Math.sin(a) * r;
      g.fillStyle(this.speedBoost ? GAME.MAGENTA_COLOR : 0xffffff, 0.08 * (1 - i / trailLen));
      g.fillCircle(tx, ty, 3 * (1 - i / trailLen));
    }

    // Speed boost indicator
    if (this.speedBoost) {
      g.lineStyle(2, GAME.MAGENTA_COLOR, 0.4);
      g.strokeCircle(cx, cy, r + 8);
    }

    // Main needle line
    g.lineStyle(3, this.speedBoost ? GAME.MAGENTA_COLOR : 0xffffff, 0.9);
    g.lineBetween(baseX, baseY, tipX, tipY);

    // Needle glow
    g.lineStyle(6, this.speedBoost ? GAME.MAGENTA_COLOR : 0xffffff, 0.2);
    g.lineBetween(baseX, baseY, tipX, tipY);

    // Center dot
    g.fillStyle(this.speedBoost ? GAME.MAGENTA_COLOR : 0xffffff, 1);
    g.fillCircle(baseX, baseY, 5);
    g.fillStyle(0x000000, 0.5);
    g.fillCircle(baseX, baseY, 2);

    // Tip arrow
    g.fillStyle(this.speedBoost ? GAME.MAGENTA_COLOR : 0xffffff, 1);
    g.fillCircle(tipX, tipY, 4);
    g.fillStyle(0xffffff, 0.5);
    g.fillCircle(tipX, tipY, 2);
  }

  private drawParticles(g: Phaser.GameObjects.Graphics) {
    for (const p of this.particles) {
      const a = p.life / p.maxLife;
      g.fillStyle(p.color, a * 0.8);
      g.fillCircle(p.x, p.y, p.size * a);
    }
  }

  getNeedleAngle() { return this.needleAngle; }
  getSpeed() { return this.speed; }
  getZone() { return this.zone; }
  getHits() { return this.hits; }
  isBlocked() { return this.blocked; }

  destroy() {
    this.graphics.destroy();
  }
}

// Need to define MAGENTA_COLOR for speed boost indicator
// It's used in the LockSystem
