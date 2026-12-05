import { mkdirSync } from "node:fs";
import path from "node:path";
import { Worker } from "node:worker_threads";
import esbuild from "esbuild";
import { describe, expect, it } from "vitest";
import { KDF_V1 } from "../../src/shared/protocol.js";

const weakKdf = { ...KDF_V1, m: 8, t: 1 };

async function bundleWorker(): Promise<string> {
  const outfile = path.join(process.cwd(), "dist/test/crypto-worker-host.mjs");
  mkdirSync(path.dirname(outfile), { recursive: true });
  await esbuild.build({
    entryPoints: [path.join(process.cwd(), "src/client/crypto-worker.ts")],
    bundle: true,
    platform: "node",
    format: "esm",
    outfile,
    banner: {
      js: `import { parentPort } from "node:worker_threads";
globalThis.self = {
  onmessage: null,
  postMessage(message) { parentPort?.postMessage(message); },
};
`,
    },
    footer: {
      js: `
parentPort?.on("message", (data) => {
  globalThis.self.onmessage?.({ data });
});
`,
    },
  });
  return outfile;
}

function ask(worker: Worker, message: unknown, timeoutMs = 5_000): Promise<unknown[]> {
  const posted: unknown[] = [];
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("crypto worker timed out")), timeoutMs);
    worker.on("message", (data: unknown) => {
      posted.push(data);
      if (typeof data === "object" && data !== null && "ok" in data) {
        clearTimeout(timer);
        resolve(posted);
      }
    });
    worker.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    worker.postMessage(message);
  });
}

describe("crypto worker", () => {
  it("rejects a non-v1 KDF on open before deriving", async () => {
    const outfile = await bundleWorker();
    const worker = new Worker(outfile, { execArgv: [] });
    try {
      const posted = await ask(worker, {
        id: 1,
        op: "open",
        password: "correct horse battery",
        fragment: "not-used",
        envelope: {
          id: "AAAAAAAAAAAAAAAAAAAAAA",
          ciphertext: "AAAA",
          nonce: "AAAA",
          salt: "AAAA",
          expiresAt: 1_700_000_000_000,
          burnAfterRead: false,
          kdf: weakKdf,
        },
      });
      expect(posted).toEqual([{ id: 1, ok: false, error: "kdf" }]);
    } finally {
      await worker.terminate();
    }
  });
});
