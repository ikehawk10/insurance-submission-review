import { useEffect, useState } from "react";
import { Badge, Group, Stack, Text } from "@mantine/core";
import { checkApiHealth, type ApiHealth } from "../lib/extractApi";

type ApiState =
  | { kind: "checking" }
  | { kind: "down" }
  | { kind: "ok"; health: ApiHealth };

function llmBadgeLabel(health: ApiHealth): string {
  if (health.llmConfigured) {
    return health.llmProvider === "ollama" ? "Ollama ready" : "OpenAI ready";
  }
  switch (health.llmStatus) {
    case "ollama_unreachable":
      return "Ollama offline";
    case "ollama_model_missing":
      return "Ollama model missing";
    case "missing_api_key":
      return "OpenAI key missing";
    default:
      return "LLM not ready";
  }
}

function llmHint(health: ApiHealth): string | null {
  if (health.llmConfigured) {
    return null;
  }
  if (health.llmMessage) {
    return health.llmMessage;
  }
  if (health.llmProvider === "ollama") {
    return "Start Ollama and pull the configured model (see README), then refresh.";
  }
  return "Set OPENAI_API_KEY or switch LLM_PROVIDER=ollama (see README).";
}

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
    const hint = llmHint(state.health);
    return (
      <Stack gap={6}>
        <Group gap="xs">
          <Badge color="lagoon" variant="light">
            API connected
          </Badge>
          <Badge
            color={state.health.llmConfigured ? "lagoon" : "yellow"}
            variant="light"
          >
            {llmBadgeLabel(state.health)}
          </Badge>
        </Group>
        {hint ? (
          <Text size="sm" c="dimmed" maw={520}>
            {hint}
          </Text>
        ) : null}
      </Stack>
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
