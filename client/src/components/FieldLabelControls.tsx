import { useState } from "react";
import { Button, Group, Stack, Text, TextInput } from "@mantine/core";
import {
  parseCorrectedValue,
  type ExtractionFieldKey,
  type FieldJudgment,
  type FieldLabel,
} from "@insurance-submission-review/shared";

type FieldLabelControlsProps = {
  fieldKey: ExtractionFieldKey;
  label: FieldLabel | undefined;
  disabled?: boolean;
  onChange: (next: FieldLabel | undefined) => void;
};

/**
 * Compact correct / incorrect controls for one extraction field.
 * Incorrect reveals an optional corrected-value input (empty → null).
 */
export function FieldLabelControls({
  fieldKey,
  label,
  disabled = false,
  onChange,
}: FieldLabelControlsProps) {
  const [draft, setDraft] = useState(() =>
    label?.judgment === "incorrect" && label.correctedValue != null
      ? String(label.correctedValue)
      : "",
  );

  function setJudgment(judgment: FieldJudgment) {
    const labeledAt = new Date().toISOString();
    if (judgment === "correct") {
      setDraft("");
      onChange({ judgment: "correct", labeledAt });
      return;
    }
    onChange({
      judgment: "incorrect",
      correctedValue: parseCorrectedValue(fieldKey, draft),
      labeledAt,
    });
  }

  function commitCorrected(raw: string) {
    setDraft(raw);
    if (label?.judgment !== "incorrect") {
      return;
    }
    onChange({
      judgment: "incorrect",
      correctedValue: parseCorrectedValue(fieldKey, raw),
      labeledAt: new Date().toISOString(),
    });
  }

  return (
    <Stack gap={6}>
      <Group gap={6} wrap="wrap">
        <Button
          size="compact-xs"
          variant={label?.judgment === "correct" ? "filled" : "light"}
          color="teal"
          disabled={disabled}
          onClick={() => setJudgment("correct")}
        >
          Correct
        </Button>
        <Button
          size="compact-xs"
          variant={label?.judgment === "incorrect" ? "filled" : "light"}
          color="orange"
          disabled={disabled}
          onClick={() => setJudgment("incorrect")}
        >
          Incorrect
        </Button>
        {label ? (
          <Button
            size="compact-xs"
            variant="subtle"
            color="gray"
            disabled={disabled}
            onClick={() => {
              setDraft("");
              onChange(undefined);
            }}
          >
            Clear
          </Button>
        ) : null}
      </Group>
      {label?.judgment === "incorrect" ? (
        <TextInput
          size="xs"
          placeholder="Corrected value (empty = null)"
          value={draft}
          disabled={disabled}
          onChange={(event) => commitCorrected(event.currentTarget.value)}
          aria-label={`Corrected value for ${fieldKey}`}
        />
      ) : null}
      {label ? (
        <Text size="xs" c="dimmed">
          {label.judgment === "correct"
            ? "Marked correct"
            : "Marked incorrect — gold value for evals"}
        </Text>
      ) : null}
    </Stack>
  );
}
