import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeSession } from "../src/session-state.mjs";

test("exports only OneAssembly cookies and storage including IndexedDB", () => {
  const indexedDB = [{ name: "auth", version: 1, stores: [] }];
  const state = sanitizeSession({
    cookies: [
      { domain: ".oneassembly.com", name: "session", value: "ok" },
      { domain: ".linkedin.com", name: "unrelated", value: "private" },
      { domain: "eviloneassembly.com", name: "lookalike", value: "bad" }
    ],
    origins: [
      { origin: "https://app.oneassembly.com", localStorage: [], indexedDB },
      { origin: "https://www.linkedin.com", localStorage: [] }
    ],
    sessionStorage: { "https://app.oneassembly.com": { auth: "ok" }, "https://www.linkedin.com": { auth: "private" } }
  });
  assert.equal(state.cookies.length, 1);
  assert.equal(state.origins.length, 1);
  assert.deepEqual(state.origins[0].indexedDB, indexedDB);
  assert.deepEqual(state.sessionStorage, { "https://app.oneassembly.com": { auth: "ok" } });
});

test("malformed bootstrap cannot replace an existing session", async () => {
  const { mkdtemp, readFile, writeFile, rm } = await import("node:fs/promises");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const { syncStorageStateFromEnv } = await import("../src/oneassembly.mjs");
  const folder = await mkdtemp(join(tmpdir(), "assembly-invalid-"));
  try {
    const path = join(folder, "session.json");
    await writeFile(path, "existing");
    await assert.rejects(syncStorageStateFromEnv({ storageStateBase64: Buffer.from("{}").toString("base64"), storageStateFile: path }));
    assert.equal(await readFile(path, "utf8"), "existing");
  } finally { await rm(folder, { recursive: true, force: true }); }
});
