import { config as loadEnv } from "dotenv";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";

// Load repo-root .env (npm workspaces run with cwd = server/)
const serverDir = fileURLToPath(new URL(".", import.meta.url));
loadEnv({ path: resolve(serverDir, "../../.env") });
loadEnv(); // also allow server/.env overrides

const PORT = Number(process.env.PORT) || 3001;
const HOST = process.env.HOST || "0.0.0.0";

const app = createApp();

app.listen(PORT, HOST, () => {
  console.log(`API listening on http://127.0.0.1:${PORT} (and localhost)`);
  if (!process.env.OPENAI_API_KEY?.trim()) {
    console.warn(
      "OPENAI_API_KEY is not set — POST /api/extract will return 503 until configured.",
    );
  }
});
