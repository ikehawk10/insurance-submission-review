import { useEffect, useState } from "react";
import { Badge, Group, Text } from "@mantine/core";
import { checkApiHealth } from "../lib/extractApi";

type ApiState = "checking" | "ok" | "down";

export function ApiStatus() {
  const [state, setState] = useState<ApiState>("checking");

  useEffect(() => {
    let cancelled = false;

    async function ping() {
      const ok = await checkApiHealth();
      if (!cancelled) {
        setState(ok ? "ok" : "down");
      }
    }

    void ping();
    const id = window.setInterval(() => void ping(), 15000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  if (state === "checking") {
    return (
      <Text size="sm" c="dimmed">
        Checking API…
      </Text>
    );
  }

  if (state === "ok") {
    return (
      <Group gap="xs">
        <Badge color="lagoon" variant="light">
          API connected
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
        process serves both the UI and <code>/api/extract-text</code>.
      </Text>
    </Group>
  );
}
