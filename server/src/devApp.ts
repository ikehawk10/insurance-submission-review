import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer as createViteServer } from "vite";
import { createApp } from "./app.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");
const clientRoot = path.join(repoRoot, "client");

const PORT = Number(process.env.PORT) || 5173;
const HOST = process.env.HOST || "127.0.0.1";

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
    console.log(`App listening on http://${HOST}:${PORT}`);
    console.log("API and Vite share this origin — uploads use /api/extract-text");
  });
}

main().catch((err) => {
  console.error("Failed to start unified dev server", err);
  process.exit(1);
});
