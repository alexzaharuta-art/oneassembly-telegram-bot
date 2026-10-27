import { randomUUID } from "node:crypto";
import { writeFile, rename, rm } from "node:fs/promises";

export function isAssemblyHost(host) {
  const value = String(host).replace(/^\./, "").toLowerCase();
  return value === "oneassembly.com" || value.endsWith(".oneassembly.com");
}

export function isAssemblyOrigin(origin) {
  try {
    const url = new URL(origin);
    return url.protocol === "https:" && isAssemblyHost(url.hostname);
  } catch { return false; }
}

export function sanitizeSession(state) {
  if (!state || !Array.isArray(state.cookies) || !Array.isArray(state.origins)) {
    throw new Error("Invalid OneAssembly session: cookies and origins must be arrays.");
  }
  return {
    cookies: state.cookies.filter((cookie) => isAssemblyHost(cookie.domain)),
    origins: state.origins.filter((entry) => isAssemblyOrigin(entry.origin)),
    sessionStorage: Object.fromEntries(
      Object.entries(state.sessionStorage || {}).filter(([origin]) => isAssemblyOrigin(origin))
    )
  };
}

export async function atomicWriteJson(path, value) {
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, JSON.stringify(value), { encoding: "utf8", mode: 0o600 });
    await rename(temporary, path);
  } finally { await rm(temporary, { force: true }); }
}

export async function captureSession(context) {
  const state = await context.storageState({ indexedDB: true });
  state.sessionStorage = {};
  for (const page of context.pages()) {
    if (!isAssemblyOrigin(page.url())) continue;
    const entry = await page.evaluate(() => ({
      origin: location.origin, values: Object.fromEntries(Object.entries(sessionStorage).filter(([key]) => key !== "__oneassembly_restored"))
    }));
    if (isAssemblyOrigin(entry.origin)) state.sessionStorage[entry.origin] = entry.values;
  }
  return sanitizeSession(state);
}
