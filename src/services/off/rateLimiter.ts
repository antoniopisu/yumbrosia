/** Finestra scorrevole: al massimo `max` richieste negli ultimi `windowMs` millisecondi. */
export class RateLimiter {
  private readonly times: number[] = [];

  constructor(
    private readonly max: number,
    private readonly windowMs: number,
    private readonly now: () => number = () => Date.now(),
  ) {}

  /** Prenota una richiesta. Se il limite è raggiunto restituisce i millisecondi da attendere. */
  tryAcquire(): { ok: true } | { ok: false; retryInMs: number } {
    const t = this.now();
    while (this.times.length > 0 && (this.times[0] ?? 0) <= t - this.windowMs) this.times.shift();
    if (this.times.length >= this.max) {
      return { ok: false, retryInMs: (this.times[0] ?? t) + this.windowMs - t };
    }
    this.times.push(t);
    return { ok: true };
  }

  /** Blocca le richieste per un po' (es. dopo un 429 del server). */
  blockFor(ms: number): void {
    const until = this.now() + ms - this.windowMs;
    this.times.length = 0;
    for (let i = 0; i < this.max; i++) this.times.push(until);
  }
}
