import assert from "node:assert/strict";
import { test } from "node:test";
import {
  chooseNewerSave,
  chooseNewestValidSave,
  CloudSaveQueue,
  isIosLike,
  resolveAuthMerge,
  shouldUseCopyBackup,
  ThrottledCloudSaver,
  transitionAuthIdentity,
} from "./persistence.ts";
import { createNewGame, deserializeSave } from "./engine.ts";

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

test("dual-slot recovery picks the newer valid slot, not the first valid one", () => {
  const now = Date.now();
  const older = { ...createNewGame("舊進度", "劍修", now - 60_000), lastSeenAt: now - 60_000 };
  const newer = { ...createNewGame("新進度", "劍修", now - 1_000), lastSeenAt: now - 1_000 };
  const parse = (raw: string) => deserializeSave(raw, now);
  // Primary valid but stale, mirror valid and newer -> restore the mirror.
  const restored = chooseNewestValidSave(
    [JSON.stringify(older), JSON.stringify(newer)],
    parse,
  );
  assert.equal(restored?.name, "新進度");
  // Order does not matter.
  assert.equal(
    chooseNewestValidSave([JSON.stringify(newer), JSON.stringify(older)], parse)?.name,
    "新進度",
  );
});

test("dual-slot recovery survives one corrupt slot", () => {
  const now = Date.now();
  const good = { ...createNewGame("完好", "法修", now - 1_000), lastSeenAt: now - 1_000 };
  const parse = (raw: string) => deserializeSave(raw, now);
  assert.equal(chooseNewestValidSave(["{broken json", JSON.stringify(good)], parse)?.name, "完好");
  assert.equal(chooseNewestValidSave([JSON.stringify(good), "{broken json"], parse)?.name, "完好");
  // Valid JSON but illegal save (realm out of range) is also skipped.
  const illegal = JSON.stringify({ ...good, realmIndex: 999 });
  assert.equal(chooseNewestValidSave([illegal, JSON.stringify(good)], parse)?.name, "完好");
  assert.equal(chooseNewestValidSave([null, null], parse), null);
  assert.equal(chooseNewestValidSave(["{broken", illegal], parse), null);
});

test("throttled cloud saver: many state updates, one write per interval", async () => {
  const writes: unknown[] = [];
  let timerCb: (() => void) | null = null;
  const saver = new ThrottledCloudSaver(
    async (data) => { writes.push(data); },
    () => {},
    {
      intervalMs: 15_000,
      retryDelaysMs: [],
      sleep: async () => {},
      setTimer: (cb) => { timerCb = cb; return 1; },
      clearTimer: () => { timerCb = null; },
    },
  );
  for (let v = 1; v <= 100; v++) saver.schedule({ v });
  assert.equal(writes.length, 0); // nothing written yet, timer armed once
  assert.ok(timerCb);
  timerCb!();
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(writes, [{ v: 100 }]); // 100 updates -> a single write of the latest
  assert.equal(saver.hasPending, false);
  assert.equal(saver.status, "saved");
});

test("throttled cloud saver: critical flush writes immediately and cancels timer", async () => {
  const writes: unknown[] = [];
  let timerCb: (() => void) | null = null;
  const saver = new ThrottledCloudSaver(
    async (data) => { writes.push(data); },
    () => {},
    {
      retryDelaysMs: [],
      sleep: async () => {},
      setTimer: (cb) => { timerCb = cb; return 1; },
      clearTimer: () => { timerCb = null; },
    },
  );
  saver.schedule({ v: 1 });
  saver.flush({ v: 2, breakthrough: true });
  assert.equal(timerCb, null);
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(writes, [{ v: 2, breakthrough: true }]);
});

test("cloud failure retains the newest unsynced snapshot for later retry", async () => {
  const writes: unknown[] = [];
  let online = false;
  const saver = new ThrottledCloudSaver(
    async (data) => {
      if (!online) throw new Error("offline");
      writes.push(data);
    },
    () => {},
    { retryDelaysMs: [1], sleep: async () => {} },
  );
  saver.flush({ v: 1 });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(saver.status, "failed");
  assert.equal(saver.hasPending, true); // latest snapshot not lost
  online = true;
  saver.flush(); // page-leave / next checkpoint retries the retained snapshot
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(writes, [{ v: 1 }]);
  assert.equal(saver.hasPending, false);
  assert.equal(saver.status, "saved");
});

test("auth identity: logout resets identity so same-account relogin merges again", () => {
  const signedIn = transitionAuthIdentity(null, { isLoggedIn: true, userId: 42 });
  assert.deepEqual(signedIn, { userId: 42, shouldMerge: true });

  const logout = transitionAuthIdentity(signedIn.userId, { isLoggedIn: false, userId: null });
  assert.deepEqual(logout, { userId: null, shouldMerge: false });

  const relogin = transitionAuthIdentity(logout.userId, { isLoggedIn: true, userId: 42 });
  assert.deepEqual(relogin, { userId: 42, shouldMerge: true });

  // Duplicate notifications while continuously signed in remain idempotent.
  assert.deepEqual(
    transitionAuthIdentity(relogin.userId, { isLoggedIn: true, userId: 42 }),
    { userId: 42, shouldMerge: false },
  );
});

test("auth merge: newer account save wins and memory is backed up", () => {
  const memory = { lastSeenAt: 100, tag: "guest" };
  const account = { lastSeenAt: 200, tag: "account" };
  const result = resolveAuthMerge(memory, account);
  assert.equal(result.winner, account);
  assert.equal(result.source, "account");
  assert.equal(result.backupMemory, true);
});

test("auth merge: guest progress newer or equal is never dropped", () => {
  const memory = { lastSeenAt: 200, tag: "guest" };
  const account = { lastSeenAt: 100, tag: "account" };
  assert.equal(resolveAuthMerge(memory, account).winner, memory);
  assert.equal(resolveAuthMerge(memory, account).backupMemory, false);
  // Tie: account already holds the guest save; keep the in-memory copy.
  const tied = { lastSeenAt: 200, tag: "account" };
  assert.equal(resolveAuthMerge(memory, tied).winner, memory);
  assert.equal(resolveAuthMerge(memory, null).winner, memory);
  assert.equal(resolveAuthMerge(null, account).winner, account);
  assert.equal(resolveAuthMerge(null, null).source, "none");
});
