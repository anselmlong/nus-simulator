import type { Job, Reply } from './worker.ts';

type Req = Job extends infer J ? (J extends { id: number } ? Omit<J, 'id'> : never) : never;
/** Two decode workers behind a promise. */
export class Loader {
  private workers: Worker[];
  private next = 0;
  private wait = new Map<number, (r: Reply) => void>();
  pending = 0;
  constructor() {
    this.workers = [0, 1].map(() => {
      const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<Reply>) => {
        const f = this.wait.get(e.data.id);
        this.wait.delete(e.data.id);
        this.pending--;
        f?.(e.data);
      };
      return w;
    });
  }
  load(job: Req): Promise<Reply> {
    const id = this.next++;
    this.pending++;
    return new Promise((ok, no) => {
      this.wait.set(id, (r) => (r.error ? no(new Error(r.error)) : ok(r)));
      this.workers[id % 2].postMessage({ ...job, id });
    });
  }
}
