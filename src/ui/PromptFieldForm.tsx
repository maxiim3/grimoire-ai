import {
  Action,
  ActionPanel,
  Clipboard,
  closeMainWindow,
  Form,
  Icon,
  Keyboard,
  showHUD,
  showToast,
  Toast,
  useNavigation,
} from "@raycast/api";
import { useState } from "react";
import { renderPrompt } from "../application/render-prompt";
import { Prompt } from "../domain/catalog";
import { MissingPromptFieldsError } from "../domain/fields";
import { formatFieldLabel } from "./prompt-presentation";

interface PromptFieldFormProps {
  readonly prompt: Prompt;
  readonly fields: readonly string[];
  readonly onSubmitPrompt: () => Promise<void>;
}

type SubmitMode = "paste" | "copy";

export function PromptFieldForm({
  prompt,
  fields,
  onSubmitPrompt,
}: PromptFieldFormProps) {
  const { pop } = useNavigation();
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((field) => [field, ""])),
  );
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});

  function handleChange(field: string, nextValue: string) {
    setValues((current) => ({ ...current, [field]: nextValue }));
    if (nextValue.trim().length > 0) {
      setErrors((current) =>
        current[field] ? { ...current, [field]: undefined } : current,
      );
    }
  }

  function handleBlur(field: string, rawValue: string | undefined) {
    if (!rawValue || rawValue.trim().length === 0) {
      setErrors((current) => ({
        ...current,
        [field]: "Ce champ est requis.",
      }));
    }
  }

  async function handleSubmit(mode: SubmitMode) {
    try {
      const rendered = renderPrompt(prompt, values);
      await onSubmitPrompt();

      if (mode === "paste") {
        await Clipboard.paste(rendered);
        pop();
        await closeMainWindow();
        await showHUD("Prompt collé");
      } else {
        await Clipboard.copy(rendered);
        pop();
        await closeMainWindow();
        await showHUD("Prompt copié");
      }
    } catch (error) {
      if (error instanceof MissingPromptFieldsError) {
        const nextErrors: Record<string, string | undefined> = {};
        for (const missingField of error.missingFields) {
          nextErrors[missingField] = "Ce champ est requis.";
        }
        setErrors(nextErrors);
        await showToast({
          style: Toast.Style.Failure,
          title: "Champs requis manquants",
          message: error.message,
        });
        return;
      }

      await showToast({
        style: Toast.Style.Failure,
        title: "Impossible de générer le prompt",
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return (
    <Form
      navigationTitle={prompt.title}
      actions={
        <ActionPanel>
          <Action.SubmitForm
            title="Coller le prompt"
            icon={Icon.Clipboard}
            onSubmit={() => {
              void handleSubmit("paste");
            }}
          />
          <Action.SubmitForm
            title="Copier le prompt"
            icon={Icon.CopyClipboard}
            shortcut={Keyboard.Shortcut.Common.Copy}
            onSubmit={() => {
              void handleSubmit("copy");
            }}
          />
        </ActionPanel>
      }
    >
      <Form.Description title="Usage" text={prompt.usageNote} />
      {fields.map((field, index) => (
        <Form.TextArea
          key={field}
          id={field}
          title={formatFieldLabel(field)}
          placeholder={`Valeur pour {{${field}}}...`}
          value={values[field] ?? ""}
          error={errors[field]}
          autoFocus={index === 0}
          onChange={(nextValue) => handleChange(field, nextValue)}
          onBlur={(event) => handleBlur(field, event.target.value)}
        />
      ))}
    </Form>
  );
}
