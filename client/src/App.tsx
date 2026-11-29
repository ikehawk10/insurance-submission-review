import { useEffect, useState } from "react";

type HealthResponse = {
  ok: boolean;
  service: string;
};

export default function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    fetch("/api/health")
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`Health check failed (${res.status})`);
        }
        return res.json() as Promise<HealthResponse>;
      })
      .then((data) => {
        if (!cancelled) {
          setHealth(data);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Unknown error");
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="page">
      <header className="header">
        <p className="eyebrow">Learning project</p>
        <h1>Insurance Submission Review</h1>
        <p className="lede">
          Upload a short text PDF, extract key business fields with page-level
          evidence, and review before anything is trusted.
        </p>
      </header>

      <section className="status" aria-live="polite">
        <h2>Scaffold status</h2>
        {error ? (
          <p className="error">
            API unreachable: {error}. Start the server with{" "}
            <code>npm run dev:server</code>.
          </p>
        ) : health?.ok ? (
          <p className="ok">
            Connected to <code>{health.service}</code>. Upload and extraction are
            not wired yet — skeleton only.
          </p>
        ) : (
          <p>Checking API…</p>
        )}
      </section>
    </main>
  );
}
