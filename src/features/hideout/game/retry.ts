const FIRST_WAIT = 1000;
const LONGEST_WAIT = 15000;
const MOST_TRIES = 6;
const STEADY_AFTER = 10000;

export class Retry {
  private tries = 0;
  private connectedAt: number | null = null;

  connected(now: number): void {
    this.connectedAt = now;
  }

  lost(now: number): number | null {
    if (this.connectedAt !== null && now - this.connectedAt >= STEADY_AFTER) this.tries = 0;
    this.connectedAt = null;
    if (this.tries >= MOST_TRIES) return null;
    return Math.min(LONGEST_WAIT, FIRST_WAIT * 2 ** this.tries++);
  }

  reset(): void {
    this.tries = 0;
    this.connectedAt = null;
  }
}
