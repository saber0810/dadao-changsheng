// Persistence helpers: iOS-safe backup choice, save-slot recovery and the
// PlayDrop appData cloud-save queue. Pure/testable; App.tsx wires the DOM.

export interface BackupEnv {
  userAgent: string;
  maxTouchPoints?: number;
  /** PlayDrop host platform when the SDK is present: "web" | "native". */
  hostPlatform?: string | null;
}

export function isIosLike(env: BackupEnv): boolean {
  // iPhone/iPad/iPod, plus iPadOS reporting as Macintosh with touch.
  return /iPhone|iPad|iPod/.test(env.userAgent)
    || (/Macintosh/.test(env.userAgent) && (env.maxTouchPoints ?? 0) > 1);
}

/**
 * Blob + a.download navigates iOS WKWebView containers (PlayDrop native app)
 * to an external file viewer and unloads the game; desktop browsers handle
 * it as a download. Native host or iOS => copyable-JSON backup instead.
 */
export function shouldUseCopyBackup(env: BackupEnv): boolean {
  return env.hostPlatform === "native" || isIosLike(env);
}

/** Pick the newer of two candidate saves by their monotonic watermark. */
export function chooseNewerSave<T extends { lastSeenAt: number }>(
  a: T | null,
  b: T | null,
): T | null {
  if (!a) return b;
  if (!b) return a;
  return b.lastSeenAt > a.lastSeenAt ? b : a;
}

export type CloudSaveStatus = "idle" | "saving" | "saved" | "failed";

/**
 * Serialized appData writer: at most one updateAppData in flight, later
 * snapshots coalesce, failures retry with backoff. "saved" is reported only
 * after the host confirms; a failed write never discards the local save.
 */
export class CloudSaveQueue {
  private pending: Record<string, unknown> | null = null;
  private running = false;
  status: CloudSaveStatus = "idle";

  constructor(
    private write: (data: Record<string, unknown>) => Promise<unknown>,
    private onStatus: (status: CloudSaveStatus) => void = () => {},
    private retryDelaysMs: number[] = [1_000, 3_000, 9_000],
    private sleep: (ms: number) => Promise<void> = (ms) =>
      new Promise((resolve) => setTimeout(resolve, ms)),
  ) {}

  enqueue(data: Record<string, unknown>): void {
    this.pending = data;
    if (!this.running) void this.drain();
  }

  private setStatus(status: CloudSaveStatus): void {
    this.status = status;
    this.onStatus(status);
  }

  private async drain(): Promise<void> {
    this.running = true;
    try {
      while (this.pending) {
        const data = this.pending;
        this.pending = null;
        this.setStatus("saving");
        let ok = false;
        for (let attempt = 0; attempt <= this.retryDelaysMs.length; attempt++) {
          try {
            await this.write(data);
            ok = true;
            break;
          } catch {
            if (attempt < this.retryDelaysMs.length) {
              await this.sleep(this.retryDelaysMs[attempt]);
            }
          }
        }
        // Only claim saved when this snapshot (and nothing newer) landed.
        this.setStatus(ok && !this.pending ? "saved" : ok ? "saving" : "failed");
        if (!ok && !this.pending) break;
      }
    } finally {
      this.running = false;
    }
  }
}
