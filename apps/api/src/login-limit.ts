// Per-process admission limit for the single-instance thesis deployment.
export class LoginLimit {
  constructor(private readonly maxAttempts = 10) {}
  private windows = new Map<string, { until: number; attempts: number }>();
  private sweepAt = 0;

  admit(email: string, now = Date.now()) {
    if (now >= this.sweepAt) {
      for (const [key, window] of this.windows) {
        if (window.until <= now) this.windows.delete(key);
      }
      this.sweepAt = now + 60_000;
    }
    const window = this.windows.get(email);
    if (window && window.until > now) return ++window.attempts <= this.maxAttempts;
    if (this.windows.size >= 10_000) return false;
    this.windows.set(email, { until: now + 300_000, attempts: 1 });
    return true;
  }
}
