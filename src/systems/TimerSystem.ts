import { GAME } from '../constants';
import { eventBus } from '../eventBus';

export class TimerSystem {
  private timeLeft: number;
  private elapsed: number = 0;
  private running: boolean = false;
  private warned: boolean = false;

  constructor() {
    this.timeLeft = GAME.DURATION;
  }

  start() {
    this.timeLeft = GAME.DURATION;
    this.elapsed = 0;
    this.running = true;
    this.warned = false;
  }

  stop() {
    this.running = false;
  }

  addTime(seconds: number) {
    this.timeLeft += seconds;
  }

  update(dt: number) {
    if (!this.running) return;
    this.elapsed += dt;
    this.timeLeft -= dt;
    if (this.timeLeft <= 5 && !this.warned) {
      this.warned = true;
      eventBus.emit('timer:warning');
    }
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.running = false;
      eventBus.emit('timer:expired');
    }
    eventBus.emit('timer:tick', this.timeLeft);
  }

  getTimeLeft() { return this.timeLeft; }
  getElapsed() { return this.elapsed; }
  isRunning() { return this.running; }
}
