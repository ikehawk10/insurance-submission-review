import { config as loadEnv } from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer as createViteServer } from "vite";
import { createApp } from "./app.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");
const clientRoot = path.join(repoRoot, "client");

// Same env loading as API-only server so /api/extract works under unified dev.
loadEnv({ path: path.resolve(repoRoot, ".env") });
loadEnv();

const PORT = Number(process.env.PORT) || 5173;
/** Listen on all interfaces so both localhost and 127.0.0.1 hit this process. */
const HOST = process.env.HOST || "0.0.0.0";

/**
 * Unified local dev server: API + Vite client on one origin.
 * Avoids proxy/localhost mismatches when the UI and API run as separate processes.
 */
async function main() {
  const app = createApp();

  const vite = await createViteServer({
    configFile: path.join(clientRoot, "vite.config.ts"),
    root: clientRoot,
    server: {
      middlewareMode: true,
      // Disable the client-only proxy; API is mounted on this same Express app.
      proxy: undefined,
    },
    appType: "spa",
  });

  app.use(vite.middlewares);

  app.listen(PORT, HOST, () => {
    console.log(
      `App listening on http://127.0.0.1:${PORT} and http://localhost:${PORT}`,
    );
    console.log(
      "Use one hostname consistently (IndexedDB history is not shared across localhost vs 127.0.0.1).",
    );
    console.log(
      "API and Vite share this origin — uploads use /api/extract (LLM) and /api/extract-text",
    );
    if (!process.env.OPENAI_API_KEY?.trim()) {
      console.warn(
        "OPENAI_API_KEY is not set — POST /api/extract will return 503 until configured.",
      );
    }
  });
}

main().catch((err) => {
  console.error("Failed to start unified dev server", err);
  process.exit(1);
});
