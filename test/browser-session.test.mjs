import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { captureSession } from "../src/session-state.mjs";
import { assertMarketplaceSession, saveStorageState } from "../src/oneassembly.mjs";
import { config } from "../src/config.mjs";

test("browser storage survives restart and rejected login cannot overwrite snapshot", { skip: !process.env.RUN_BROWSER_TESTS }, async () => {
  const folder = await mkdtemp(join(tmpdir(), "assembly-browser-test-"));
  const originalFile = config.storageStateFile;
  config.storageStateFile = join(folder, "session.json");
  let context;
  try {
    const profile = join(folder, "profile");
    context = await chromium.launchPersistentContext(profile, { headless: true });
    await context.route("**/*", (route) => route.fulfill({ contentType: "text/html", body: "<h1>Marketplace Listings</h1><p>Purchase Price: $10</p>" }));
    const page = await context.newPage();
    await page.goto(config.marketplaceUrl);
    await page.evaluate(async () => {
      localStorage.setItem("refreshed", "yes");
      sessionStorage.setItem("auth", "tab-token");
      await new Promise((resolve, reject) => {
        const request = indexedDB.open("auth-test", 1);
        request.onupgradeneeded = () => request.result.createObjectStore("tokens");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction("tokens", "readwrite");
          tx.objectStore("tokens").put("refresh-token", "key");
          tx.oncomplete = () => { db.close(); resolve(); };
        };
      });
    });
    await saveStorageState(context, page);
    const state = JSON.parse(await readFile(config.storageStateFile, "utf8"));
    assert.equal(state.sessionStorage["https://app.oneassembly.com"].auth, "tab-token");
    assert.equal(state.origins[0].indexedDB[0].name, "auth-test");
    await page.goto("https://login.oneassembly.com/");
    await page.setContent('<input type="password"><p>Invalid email or password</p>');
    await assert.rejects(assertMarketplaceSession(page), { code: "ONEASSEMBLY_CREDENTIALS" });
    await assert.rejects(saveStorageState(context, page));
    assert.deepEqual(JSON.parse(await readFile(config.storageStateFile, "utf8")), state);
    await page.setContent("<p>Verify you are human</p>");
    await assert.rejects(assertMarketplaceSession(page), { code: "ONEASSEMBLY_CAPTCHA" });
    await page.setContent('<input type="password">');
    await assert.rejects(assertMarketplaceSession(page), { code: "ONEASSEMBLY_LOGIN" });
    await context.close();
    context = await chromium.launchPersistentContext(profile, { headless: true });
    await context.route("**/*", (route) => route.fulfill({ contentType: "text/html", body: "<p>Purchase Price: $10</p>" }));
    const restored = await context.newPage();
    await restored.goto(config.marketplaceUrl);
    assert.equal(await restored.evaluate(() => localStorage.getItem("refreshed")), "yes");
    const after = await captureSession(context);
    assert.equal(after.origins[0].indexedDB[0].name, "auth-test");
  } finally {
    config.storageStateFile = originalFile;
    await context?.close();
    await rm(folder, { recursive: true, force: true });
  }
});
