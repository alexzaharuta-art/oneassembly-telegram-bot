import { spawnSync } from "node:child_process";

// Ignore old deployments and checks when confirming this upload.
const startedAt = Date.parse(process.env.REFRESH_STARTED_AT || "") || Date.now();
const deadline = Date.now() + 5 * 60000;
while (Date.now() < deadline) {
  const result = spawnSync("npx", ["--yes", "@railway/cli@5.71.0", "logs", "--latest", "--project", "2c226a5d-eb7d-432e-a754-73f764d5eed3", "--service", "oneassembly-telegram-bot", "--environment", "production", "--lines", "100", "--json"], {
    encoding: "utf8", timeout: 20000, maxBuffer: 2 * 1024 * 1024
  });
  if (result.status === 0) {
    let started = false;
    for (const line of result.stdout.split(/\r?\n/)) {
      let entry;
      try { entry = JSON.parse(line); } catch { continue; }
      if (Date.parse(entry.timestamp) < startedAt || !Number.isFinite(Date.parse(entry.timestamp))) continue;
      const message = entry.message || "";
      if (/Bot starting\./.test(message)) started = true;
      if (started && /Check completed|No changes\. Products:|Initial baseline saved/.test(message)) {
        console.log(`Railway verified: ${message}`);
        process.exit(0);
      }
      if (started && /OneAssembly (CAPTCHA|auth):/.test(message)) {
        console.error("Railway started but OneAssembly still requires login or CAPTCHA. The upload alone did not restore access.");
        process.exit(1);
      }
    }
  }
  await new Promise((resolve) => setTimeout(resolve, 10000));
}
console.error("Session uploaded, but a successful marketplace check was not confirmed within 5 minutes. Check Railway logs or Telegram /status.");
process.exit(1);
