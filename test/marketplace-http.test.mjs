import assert from "node:assert/strict";
import test from "node:test";
import { isMarketplaceAccessDenied, marketplaceHttpError, navigateMarketplace } from "../src/marketplace-http.mjs";

test("reads the main navigation response and rejects a real HTTP 403", async () => {
  const goto = async (url, options) => {
    assert.equal(url, "https://example.test/marketplace");
    assert.equal(options.waitUntil, "domcontentloaded");
    return { status: () => 403 };
  };
  await assert.rejects(navigateMarketplace({ goto }, "https://example.test/marketplace", 2000), (error) => {
    assert.equal(error.httpStatus, 403);
    assert.ok(isMarketplaceAccessDenied(error));
    assert.match(error.message, /HTTP 403/);
    return true;
  });
});

test("distinguishes an HTTP 200 error page from an actual 403 response", () => {
  const error = marketplaceHttpError(200, "403 Forbidden");
  assert.ok(isMarketplaceAccessDenied(error));
  assert.match(error.message, /HTTP 200; страница 403/);
  assert.equal(marketplaceHttpError(200, "Assembly"), null);
});

test("preserves null and successful status and does not suspend on server errors", async () => {
  assert.equal(await navigateMarketplace({ goto: async () => null }), null);
  assert.equal(await navigateMarketplace({ goto: async () => ({ status: () => 200 }) }), 200);
  const error = marketplaceHttpError(503);
  assert.equal(error.httpStatus, 503);
  assert.equal(isMarketplaceAccessDenied(error), false);
});
