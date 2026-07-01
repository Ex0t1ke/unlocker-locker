import { GAME } from '../constants';
import { eventBus } from '../eventBus';

export class ComboSystem {
  private combo: number = 0;
  private maxCombo: number = 0;
  private multiplier: number = 1;

  reset() {
    this.combo = 0;
    this.maxCombo = 0;
    this.multiplier = 1;
  }

  addHit() {
    this.combo++;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    this.updateMultiplier();
  }

  miss() {
    this.combo = 0;
    this.multiplier = 1;
    eventBus.emit('combo:reset');
  }

  private updateMultiplier() {
    this.multiplier = 1;
    for (const tier of GAME.COMBO_TIERS) {
      if (this.combo >= tier.threshold) {
        this.multiplier = tier.multiplier;
      }
    }
    eventBus.emit('combo:update', this.combo, this.multiplier);
  }

  getCombo() { return this.combo; }
  getMaxCombo() { return this.maxCombo; }
  getMultiplier() { return this.multiplier; }
}
