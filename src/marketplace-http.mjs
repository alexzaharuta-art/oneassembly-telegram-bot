export function marketplaceHttpError(httpStatus, title = "") {
  const forbidden = httpStatus === 403 || /^403(?:\s|$)/.test(title.trim());
  if (!forbidden && !(httpStatus >= 400)) return null;

  const status = httpStatus == null ? "HTTP-статус неизвестен" : `HTTP ${httpStatus}`;
  const pageStatus = forbidden && httpStatus !== 403 ? "; страница 403" : "";
  const error = new Error(forbidden
    ? `OneAssembly: доступ к каталогу отклонён (${status}${pageStatus}). Автопроверки приостановлены.`
    : `OneAssembly: не удалось открыть каталог (${status}).`);
  error.code = forbidden ? "ONEASSEMBLY_ACCESS_DENIED" : "ONEASSEMBLY_HTTP_ERROR";
  error.httpStatus = httpStatus;
  return error;
}

export function isMarketplaceAccessDenied(error) {
  return error?.code === "ONEASSEMBLY_ACCESS_DENIED";
}

export async function navigateMarketplace(page, url, timeout) {
  const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout });
  const httpStatus = response?.status() ?? null;
  const error = marketplaceHttpError(httpStatus);
  if (error) throw error;
  return httpStatus;
}
