import { readFile } from "node:fs/promises";
import { config } from "./config.mjs";
import { sanitizeSession } from "./session-state.mjs";

const body = await readFile(config.storageStateFile, "utf8");
console.log(Buffer.from(JSON.stringify(sanitizeSession(JSON.parse(body))), "utf8").toString("base64"));
