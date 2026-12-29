// The one owner of time scale. Hitstop and slow-mo are deadlines on a real-time clock, so
// overlapping hits share one stop instead of stacking, and nothing else may scale dt.
export const FEEL = { small: 0, medium: 0.045, large: 0.12 };
export class TimeKeeper {
  constructor() { this.reset(); }
  reset() { this.now = 0; this.stopEnd = 0; this.lastStop = -9; this.slowEnd = 0; this.slowScale = 1; this.scale = 1; }
  stop(tier) {
    const d = FEEL[tier]; if (!d) return;
    if (tier === 'medium' && this.now < this.lastStop + 0.16) return; // a flurry of kills must not stutter
    this.stopEnd = Math.max(this.stopEnd, this.now + d); this.lastStop = this.now;
  }
  slow(scale, sec) { if (this.now >= this.slowEnd || scale < this.slowScale) this.slowScale = scale; this.slowEnd = Math.max(this.slowEnd, this.now + sec); }
  get slowed() { return this.now < this.slowEnd; }
  step(realDt) { this.now += realDt; return (this.scale = this.now < this.stopEnd ? 0.06 : this.now < this.slowEnd ? this.slowScale : 1); }
}
