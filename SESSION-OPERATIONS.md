# OneAssembly session persistence

The bot keeps one Chromium profile under `BOT_DATA_DIR/oneassembly-browser-profile`.
On Railway, `BOT_DATA_DIR` must point to the mounted volume (`/data`). Run one
replica per profile. Never open the same profile from a second process.

`ONEASSEMBLY_STORAGE_STATE_BASE64` seeds the profile on first use and whenever
the supplied session changes. Subsequent starts reuse the profile and restore
missing session cookies from the last verified snapshot without replacing newer
profile cookies. Successful checks save cookies, localStorage, IndexedDB and
OneAssembly tab sessionStorage atomically. SIGTERM and Telegram restart close
Chromium gracefully so the profile can flush its data.

Only HTTPS OneAssembly origins and OneAssembly cookie domains are exported.
CAPTCHA pages and unsuccessful login pages cannot replace the verified snapshot.
Telegram errors distinguish a login request, rejected credentials and a detected
CAPTCHA. A generic login redirect does not prove why the server ended a session.

On the Mac, run `scripts/reauth-railway.command`. It checks Railway CLI login,
links the intended project/service/environment, opens the dedicated OneAssembly
profile, validates Marketplace before saving, exports a filtered session, then
waits up to five minutes for a new bot startup and successful product check.
Manual CAPTCHA or additional verification must be completed in the browser.

Basic checks: `npm test` and `bash -n scripts/reauth-railway.command`.
Browser integration check: `RUN_BROWSER_TESTS=1 npm test` with Chromium installed.
The browser test intercepts navigation and does not contact OneAssembly.

These changes reduce client-side loss of authentication. They cannot override
the server's maximum session lifetime, credential revocation or CAPTCHA policy.
