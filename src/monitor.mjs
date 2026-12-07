import { config } from "./config.mjs";
import { isMarketplaceAccessDenied, marketplaceHttpError, navigateMarketplace } from "./marketplace-http.mjs";
import { openMarketplace, loginWithCredentials, extractAllProducts, saveStorageState } from "./oneassembly.mjs";
import { readJson, writeJson } from "./storage.mjs";

let activeSession = null;

export async function checkMarketplace() {
  const maxAttempts = 2;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await checkMarketplaceOnce();
    } catch (error) {
      await resetMarketplaceSession();
      if (attempt === maxAttempts || isMarketplaceAccessDenied(error) || isAuthenticationError(error)) throw error;

      console.warn(
        `[${new Date().toISOString()}] Marketplace check attempt ${attempt} failed: ${error.message}. Retrying with a fresh browser.`
      );
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
}

async function checkMarketplaceOnce() {
  const { context, page, httpStatus } = await getMarketplaceSession();
  page.setDefaultTimeout(config.checkTimeoutMs);
  page.setDefaultNavigationTimeout(config.checkTimeoutMs);
  await withTimeout(loginWithCredentials(page), config.checkTimeoutMs, "Проверка входа зависла и была остановлена");

  const products = await withTimeout(
    extractAllProducts(page),
    config.checkTimeoutMs,
    "Проверка маркетплейса зависла и была остановлена"
  );
  if (!products.length) {
    const title = await page.title().catch(() => "");
    const accessError = marketplaceHttpError(httpStatus, title);
    if (accessError) throw accessError;
    const url = page.url();
    if (/login\.oneassembly\.com|recaptcha\.net|auth0\.com/i.test(url)) {
      throw new Error("OneAssembly открыл страницу входа вместо маркетплейса. Обнови сессию: npm run auth, затем npm run print-session-env и замени ONEASSEMBLY_STORAGE_STATE_BASE64 в Railway.");
    }
    throw new Error(`No products found. HTTP status: ${httpStatus ?? "unknown"}. Page title: ${title || "unknown"}. URL: ${url}`);
  }

  await withTimeout(saveStorageState(context, page), 30000, "Сохранение сессии заняло слишком много времени").catch((error) => {
    console.warn(`Could not save browser session: ${error.message}`);
  });

  const current = Object.fromEntries(products.map((product) => [product.id, product]));
  const previous = await readJson(config.productsFile, null);
  const isInitialBaseline = !previous;
  const changes = previous ? findNewOrRepricedProducts(previous, current) : [];

  await writeJson(config.productsFile, current);
  return { products, changes, isInitialBaseline };
}

async function getMarketplaceSession() {
  if (
    activeSession?.browser?.isConnected() &&
    !activeSession.page.isClosed()
  ) {
    activeSession.httpStatus = await navigateMarketplace(activeSession.page, config.marketplaceUrl, config.checkTimeoutMs);
    return activeSession;
  }

  await resetMarketplaceSession();
  activeSession = await openMarketplace();
  return activeSession;
}

export async function closeMarketplaceSession() {
  await resetMarketplaceSession();
}

async function resetMarketplaceSession() {
  const session = activeSession;
  activeSession = null;
  if (!session?.browser) return;
  await withTimeout(session.browser.close(), 15000, "Браузер не закрылся за 15 секунд").catch((error) => {
    console.warn(error.message);
  });
}

function withTimeout(promise, timeoutMs, message) {
  let timeout;
  const timer = new Promise((_, reject) => {
    timeout = setTimeout(() => reject(new Error(message)), timeoutMs);
  });

  return Promise.race([promise, timer]).finally(() => clearTimeout(timeout));
}

function isAuthenticationError(error) {
  return /повторный вход|recaptcha|captcha|login|auth/i.test(error?.message || "");
}

function findNewOrRepricedProducts(previous, current) {
  const changes = [];
  for (const [id, product] of Object.entries(current)) {
    const old = previous[id];
    if (!old) {
      changes.push({ type: "new", product });
      continue;
    }
    if (old.price !== product.price || old.unitPrice !== product.unitPrice) {
      changes.push({ type: "price", product, old });
    }
  }
  return changes;
}
