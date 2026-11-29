import { useEffect, useState } from "react";
import { Badge, Group, Text } from "@mantine/core";
import { checkApiHealth, type ApiHealth } from "../lib/extractApi";

type ApiState =
  | { kind: "checking" }
  | { kind: "down" }
  | { kind: "ok"; health: ApiHealth };

export function ApiStatus() {
  const [state, setState] = useState<ApiState>({ kind: "checking" });

  useEffect(() => {
    let cancelled = false;

    async function ping() {
      const health = await checkApiHealth();
      if (!cancelled) {
        setState(
          health.ok ? { kind: "ok", health } : { kind: "down" },
        );
      }
    }

    void ping();
    const id = window.setInterval(() => void ping(), 15000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  if (state.kind === "checking") {
    return (
      <Text size="sm" c="dimmed">
        Checking API…
      </Text>
    );
  }

  if (state.kind === "ok") {
    return (
      <Group gap="xs">
        <Badge color="lagoon" variant="light">
          API connected
        </Badge>
        <Badge
          color={state.health.llmConfigured ? "lagoon" : "yellow"}
          variant="light"
        >
          {state.health.llmConfigured ? "LLM ready" : "LLM key missing"}
        </Badge>
      </Group>
    );
  }

  return (
    <Group gap="xs" align="flex-start">
      <Badge color="red" variant="light">
        API offline
      </Badge>
      <Text size="sm" c="red" maw={420}>
        From the repo root run <code>npm run dev</code>, then open{" "}
        <code>http://localhost:5173</code> (stick to one hostname). That one
        process serves both the UI and <code>/api/extract</code>.
      </Text>
    </Group>
  );
}
