import type { Job, Reply } from './worker.ts';

type Req = Job extends infer J ? (J extends { id: number } ? Omit<J, 'id'> : never) : never;

/** Two decode workers behind a promise, with crash recovery and a wake hook for the render loop. */
export class Loader {
  private workers: Worker[] = [];
  private jobs: Set<number>[] = [new Set(), new Set()];
  private next = 0;
  private wait = new Map<number, (r: Reply) => void>();
  pending = 0;
  onDone?: () => void;
  onError?: () => void;

  constructor() {
    this.workers = [0, 1].map((slot) => this.spawn(slot));
  }

  private spawn(slot: number): Worker {
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<Reply>) => {
      const id = e.data.id,
        f = this.wait.get(id);
      if (!f) return;
      this.wait.delete(id);
      this.jobs[slot].delete(id);
      this.pending--;
      f(e.data);
      if (e.data.error) this.onError?.();
      this.onDone?.();
    };
    const fail = (reason: string) => {
      const lost = [...this.jobs[slot]];
      this.jobs[slot].clear();
      for (const id of lost) {
        const f = this.wait.get(id);
        if (!f) continue;
        this.wait.delete(id);
        this.pending--;
        f({ id, error: reason });
      }
      try {
        w.terminate();
      } catch {
        // ignore termination error on already-dead worker
      }
      this.workers[slot] = this.spawn(slot);
      this.onError?.();
      this.onDone?.();
    };
    w.onerror = (e: ErrorEvent) => {
      e.preventDefault();
      fail(e.message || 'Tile decode worker crashed');
    };
    w.onmessageerror = () => fail('Tile decode worker message error');
    return w;
  }

  load(job: Req): Promise<Reply> {
    const id = this.next++,
      slot = id % this.workers.length;
    this.pending++;
    this.jobs[slot].add(id);
    return new Promise((ok, no) => {
      this.wait.set(id, (r) => (r.error ? no(new Error(r.error)) : ok(r)));
      try {
        this.workers[slot].postMessage({ ...job, id });
      } catch (err) {
        this.wait.delete(id);
        this.jobs[slot].delete(id);
        this.pending--;
        no(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  dispose() {
    for (const w of this.workers) {
      try {
        w.terminate();
      } catch {
        // ignore
      }
    }
    this.wait.clear();
    for (const s of this.jobs) s.clear();
    this.pending = 0;
  }
}
