export interface SoccerNetSample<T extends { t: number }> {
  prev: T;
  next: T;
  alpha: number;
  extrapSec: number;
}

export class SnapshotBuffer<T extends { t: number }> {
  private readonly items: T[] = [];
  private readonly maxItems: number;

  constructor(maxItems = 18) {
    this.maxItems = Math.max(4, maxItems);
  }

  clear(): void {
    this.items.length = 0;
  }

  get length(): number {
    return this.items.length;
  }

  push(snapshot: T): void {
    const last = this.items[this.items.length - 1];
    if (last && snapshot.t <= last.t) {
      this.items[this.items.length - 1] = snapshot;
      return;
    }
    this.items.push(snapshot);
    if (this.items.length > this.maxItems) {
      this.items.splice(0, this.items.length - this.maxItems);
    }
  }

  latest(): T | null {
    return this.items.length > 0 ? this.items[this.items.length - 1] : null;
  }

  sample(nowMs: number, renderDelayMs = 42, maxExtrapSec = 0.09): SoccerNetSample<T> | null {
    const n = this.items.length;
    if (n === 0) return null;
    if (n === 1) {
      const only = this.items[0];
      const extrapSec = Math.max(0, Math.min(maxExtrapSec, (nowMs - renderDelayMs - only.t) / 1000));
      return { prev: only, next: only, alpha: 1, extrapSec };
    }

    const renderTime = nowMs - Math.max(0, renderDelayMs);
    if (renderTime <= this.items[0].t) {
      return { prev: this.items[0], next: this.items[1], alpha: 0, extrapSec: 0 };
    }

    for (let i = 0; i < n - 1; i++) {
      const prev = this.items[i];
      const next = this.items[i + 1];
      if (renderTime >= prev.t && renderTime <= next.t) {
        const span = Math.max(1, next.t - prev.t);
        const alpha = Math.max(0, Math.min(1, (renderTime - prev.t) / span));
        return { prev, next, alpha, extrapSec: 0 };
      }
    }

    const newest = this.items[n - 1];
    const extrapSec = Math.max(0, Math.min(maxExtrapSec, (renderTime - newest.t) / 1000));
    return {
      prev: this.items[n - 2],
      next: newest,
      alpha: 1,
      extrapSec,
    };
  }
}
