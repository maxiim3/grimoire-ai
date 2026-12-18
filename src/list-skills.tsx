import os from "node:os";
import { useCallback, useEffect, useState } from "react";
import { SkillInventory } from "../core/skills";
import { loadSkillInventory } from "./application/load-skill-inventory";
import { FilesystemSkillSource } from "./infrastructure/filesystem-skill-source";
import { SkillListView } from "./ui/SkillListView";

export default function ListSkillsCommand() {
  const [inventory, setInventory] = useState<SkillInventory | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let isCancelled = false;
    setIsLoading(true);

    loadSkillInventory(new FilesystemSkillSource({ homeDir: os.homedir() }))
      .then((loaded) => {
        if (!isCancelled) {
          setInventory(loaded);
          setErrorMessage(null);
        }
      })
      .catch((error: unknown) => {
        if (!isCancelled) {
          setErrorMessage(
            error instanceof Error ? error.message : String(error),
          );
        }
      })
      .finally(() => {
        if (!isCancelled) setIsLoading(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [reloadToken]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  return (
    <SkillListView
      inventory={inventory}
      isLoading={isLoading}
      errorMessage={errorMessage}
      onReload={reload}
    />
  );
}
