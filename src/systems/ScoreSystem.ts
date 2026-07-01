import { GAME } from '../constants';
import { eventBus } from '../eventBus';

export class ScoreSystem {
  private score: number = 0;

  reset() { this.score = 0; }

  addHit(multiplier: number) {
    const points = Math.round(GAME.SCORE_PER_HIT * multiplier);
    this.score += points;
    eventBus.emit('score:update', this.score);
    return points;
  }

  getScore() { return this.score; }

  getRewardsUnlocked(): number[] {
    return GAME.REWARD_THRESHOLDS.filter(t => this.score >= t);
  }

  getCurrentRewardIndex(): number {
    for (let i = GAME.REWARD_THRESHOLDS.length - 1; i >= 0; i--) {
      if (this.score >= GAME.REWARD_THRESHOLDS[i]) return i;
    }
    return -1;
  }

  /** Theoretical max score for anti-cheat: 1000 * (30s / min_cycle_time) * max_combo */
  static getTheoreticalMax(): number {
    const minCycle = (GAME.MIN_ZONE_SIZE / (GAME.BASE_NEEDLE_SPEED * GAME.SPEED_BOOST_MULTIPLIER));
    const maxHits = Math.ceil(GAME.DURATION / minCycle);
    return GAME.SCORE_PER_HIT * maxHits * 1.5;
  }
}
