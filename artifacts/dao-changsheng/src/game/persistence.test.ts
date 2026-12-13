import assert from "node:assert/strict";
import { test } from "node:test";
import { chooseNewerSave, CloudSaveQueue, isIosLike, shouldUseCopyBackup } from "./persistence.ts";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile";
const DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120";
const IPADOS = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15";

test("iOS detection incl. iPadOS-as-Macintosh", () => {
  assert.equal(isIosLike({ userAgent: IPHONE }), true);
  assert.equal(isIosLike({ userAgent: IPADOS, maxTouchPoints: 5 }), true);
  assert.equal(isIosLike({ userAgent: IPADOS, maxTouchPoints: 0 }), false);
  assert.equal(isIosLike({ userAgent: ANDROID }), false);
  assert.equal(isIosLike({ userAgent: DESKTOP }), false);
});

test("copy backup on iOS/native host, download elsewhere", () => {
  assert.equal(shouldUseCopyBackup({ userAgent: IPHONE }), true);
  assert.equal(shouldUseCopyBackup({ userAgent: ANDROID, hostPlatform: "native" }), true);
  assert.equal(shouldUseCopyBackup({ userAgent: ANDROID, hostPlatform: "web" }), false);
  assert.equal(shouldUseCopyBackup({ userAgent: DESKTOP }), false);
});

test("newer save wins, nulls tolerated", () => {
  const a = { lastSeenAt: 100 };
  const b = { lastSeenAt: 200 };
  assert.equal(chooseNewerSave(a, b), b);
  assert.equal(chooseNewerSave(b, a), b);
  assert.equal(chooseNewerSave(a, null), a);
  assert.equal(chooseNewerSave(null, b), b);
  assert.equal(chooseNewerSave(null, null), null);
});

test("cloud queue serializes, coalesces and reports saved only after success", async () => {
  const writes: unknown[] = [];
  const statuses: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  const queue = new CloudSaveQueue(
    async (data) => { writes.push(data); await gate; },
    (s) => statuses.push(s),
    [],
    async () => {},
  );
  queue.enqueue({ v: 1 });
  queue.enqueue({ v: 2 });
  queue.enqueue({ v: 3 });
  assert.deepEqual(statuses, ["saving"]); // not "saved" before host confirms
  release();
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(writes, [{ v: 1 }, { v: 3 }]); // v2 coalesced away
  assert.equal(statuses.at(-1), "saved");
});

test("cloud queue retries then reports failed without throwing", async () => {
  let attempts = 0;
  const statuses: string[] = [];
  const queue = new CloudSaveQueue(
    async () => { attempts++; throw new Error("offline"); },
    (s) => statuses.push(s),
    [1, 1],
    async () => {},
  );
  queue.enqueue({ v: 1 });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(attempts, 3);
  assert.equal(statuses.at(-1), "failed");
});
