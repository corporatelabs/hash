import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { MiniRedis } from "../../src/storage/redis-client.js";
import { RedisBackend } from "../../src/storage/redis.js";
import { sampleRecord } from "../helpers/record.js";

const url = process.env.REDIS_URL ?? "redis://127.0.0.1:6379";
let backend: RedisBackend | null = null;
let redis: MiniRedis | null = null;
let prefix = "";

async function connect(): Promise<RedisBackend | null> {
  let probe: MiniRedis | null = null;
  try {
    probe = await MiniRedis.connect(url, 400);
    await probe.ping();
    await probe.quit();
  } catch {
    probe?.disconnect();
    return null;
  }
  prefix = `hash:test:${crypto.randomUUID()}`;
  redis = await MiniRedis.connect(url);
  return new RedisBackend(redis, prefix);
}

async function tamperKdf(id: string, field: "m" | "t" | "p" | "hashLen", value: number): Promise<string> {
  const key = `${prefix}:snippet:${id}`;
  const raw = await redis?.get(key);
  if (!raw) throw new Error("missing redis snippet");
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== "object" || parsed === null || !("kdf" in parsed)) throw new Error("bad redis snippet");
  const record = parsed as { kdf: Record<string, number>; ciphertext: string };
  record.kdf[field] = value;
  await redis?.command("SET", key, JSON.stringify(record));
  return record.ciphertext;
}

const tampers = [
  { field: "m" as const, value: 8 },
  { field: "t" as const, value: 1 },
  { field: "p" as const, value: 4 },
  { field: "hashLen" as const, value: 16 },
];

describe("redis", () => {
  beforeAll(async () => {
    backend = await connect();
    if (!backend && process.env.CI === "true") throw new Error("Redis is required in CI");
  });

  afterAll(async () => {
    await backend?.close();
  });

  it("lets exactly one concurrent reader burn a one-time snippet", async () => {
    if (!backend) return;
    const now = Date.now();
    const record = sampleRecord(now, { burnAfterRead: true });
    expect(await backend.snippets.create(record)).toBe("created");
    const results = await Promise.all(Array.from({ length: 8 }, () => backend?.snippets.open(record.id, now)));
    const ok = results.filter((result) => result?.status === "ok");
    expect(ok).toHaveLength(1);
    expect(results.filter((result) => result?.status === "gone" && result.reason === "burned")).toHaveLength(7);
    const again = await backend.snippets.open(record.id, now);
    expect(again).toEqual({ status: "gone", reason: "burned" });
  });

  it("expires without handing out ciphertext", async () => {
    if (!backend) return;
    const now = Date.now();
    const record = sampleRecord(now, { expiresAt: now - 5_000, burnAfterRead: true });
    expect(await backend.snippets.create(record)).toBe("created");
    const results = await Promise.all(Array.from({ length: 6 }, () => backend?.snippets.open(record.id, now)));
    expect(results.every((result) => result?.status === "gone" && result.reason === "expired")).toBe(true);
  });

  it("treats a stored record with tampered KDF params as missing", async () => {
    if (!backend || !redis) return;
    const now = Date.now();
    for (const { field, value } of tampers) {
      const record = sampleRecord(now);
      expect(await backend.snippets.create(record)).toBe("created");
      const logs: string[] = [];
      const spy = vi.spyOn(console, "log").mockImplementation((message: unknown) => {
        logs.push(String(message));
      });
      const ciphertext = await tamperKdf(record.id, field, value);
      const opened = await backend.snippets.open(record.id, now);
      spy.mockRestore();
      expect(opened).toEqual({ status: "gone", reason: "missing" });
      expect(logs.some((line) => line.includes(ciphertext) || line.includes(record.id) || line.includes(record.salt))).toBe(
        false,
      );
      expect(logs.some((line) => line.includes('"event":"snippet.corrupt_kdf"') && line.includes(`"${field}":${value}`))).toBe(
        true,
      );
    }
  });

  it("does not expose a burned tombstone for a one-time snippet with a tampered KDF", async () => {
    if (!backend || !redis) return;
    const now = Date.now();
    const record = sampleRecord(now, { burnAfterRead: true });
    expect(await backend.snippets.create(record)).toBe("created");
    await tamperKdf(record.id, "m", 8);
    expect(await backend.snippets.open(record.id, now)).toEqual({ status: "gone", reason: "missing" });
    expect(await backend.snippets.open(record.id, now)).toEqual({ status: "gone", reason: "missing" });
  });
});
