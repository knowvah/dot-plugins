import type { WorkerReply } from '../../src/data/protocol.js';

/** Stands in for a browser worker. Tests send its replies by hand. */
export class FakeWorker {
  onmessage: ((event: { data: WorkerReply }) => void) | null = null;
  onerror: ((event: { message: string }) => void) | null = null;
  onmessageerror: (() => void) | null = null;
  terminated = false;
  readonly received: { message: unknown; transfer: unknown }[] = [];

  postMessage(message: unknown, transfer: unknown): void {
    this.received.push({ message, transfer });
  }
  terminate(): void {
    this.terminated = true;
  }
  reply(data: WorkerReply): void {
    this.onmessage?.({ data });
  }
}

/** Makes workers on demand and keeps every one for inspection. */
export function fakeWorkers() {
  const all: FakeWorker[] = [];
  const create = (): Worker => {
    const worker = new FakeWorker();
    all.push(worker);
    return worker as unknown as Worker;
  };
  return { all, create };
}
