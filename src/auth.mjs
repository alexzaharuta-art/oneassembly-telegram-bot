import { config } from "./config.mjs";
import { createInterface } from "node:readline/promises";
import { loginWithCredentials, openMarketplace, saveStorageState } from "./oneassembly.mjs";

const { browser, context, page } = await openMarketplace({ headed: true });

console.log("Browser opened. Log in to OneAssembly if needed.");
console.log("After marketplace loads, return here and press Enter.");

const input = createInterface({ input: process.stdin, output: process.stdout });
try {
  await loginWithCredentials(page).catch((error) => console.log(error.message));
  while (true) {
    await input.question("When Marketplace is visible, press Enter: ");
    try {
      await saveStorageState(context, page);
      console.log(`Verified OneAssembly session saved to ${config.storageStateFile}`);
      break;
    } catch (error) {
      console.error(error.message);
      console.log("Complete login in the browser and try again. Existing session file was kept.");
    }
  }
} finally {
  input.close();
  await context.close();
}
