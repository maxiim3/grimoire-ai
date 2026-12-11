import {
  Action,
  ActionPanel,
  Form,
  Icon,
  showToast,
  Toast,
  useNavigation,
} from "@raycast/api";
import { useState } from "react";
import { WebappManager } from "../application/webapp-manager";

interface WebappPathFormProps {
  readonly manager: WebappManager;
  readonly initialPath?: string;
  readonly onSaved: () => Promise<void>;
}

interface PathFormValues {
  readonly directory: string[];
}

export function WebappPathForm({
  manager,
  initialPath,
  onSaved,
}: WebappPathFormProps) {
  const { pop } = useNavigation();
  const [errorMessage, setErrorMessage] = useState<string | undefined>(
    undefined,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(values: PathFormValues) {
    const selected = values.directory[0];
    if (!selected) {
      setErrorMessage("Sélectionnez le dossier du dépôt grimoire-ai ou web/.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(undefined);

    try {
      const normalizedWebDir = await manager.validateAndSavePath(selected);
      await showToast({
        style: Toast.Style.Success,
        title: "Chemin enregistré",
        message: normalizedWebDir,
      });
      await onSaved();
      pop();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setErrorMessage(message);
      await showToast({
        style: Toast.Style.Failure,
        title: "Dossier invalide",
        message,
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Form
      isLoading={isSubmitting}
      navigationTitle="Configurer le chemin du dépôt"
      actions={
        <ActionPanel>
          <Action.SubmitForm
            title="Enregistrer le chemin"
            icon={Icon.Check}
            onSubmit={handleSubmit}
          />
        </ActionPanel>
      }
    >
      <Form.Description text="Sélectionnez la racine de votre clone local grimoire-ai ou directement son sous-dossier web/." />
      <Form.FilePicker
        id="directory"
        title="Dossier du dépôt"
        allowMultipleSelection={false}
        canChooseDirectories
        canChooseFiles={false}
        defaultValue={initialPath ? [initialPath] : []}
        error={errorMessage}
        onChange={() => {
          if (errorMessage) {
            setErrorMessage(undefined);
          }
        }}
      />
    </Form>
  );
}
