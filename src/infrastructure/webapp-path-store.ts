import { LocalStorage } from "@raycast/api";
import { WebappPathStore } from "../application/webapp-manager";

const WEBAPP_PATH_STORAGE_KEY = "grimoire.webappRepoPath";

export class RaycastWebappPathStore implements WebappPathStore {
  async getPath(): Promise<string | null> {
    const stored = await LocalStorage.getItem<string>(WEBAPP_PATH_STORAGE_KEY);
    return typeof stored === "string" && stored.trim().length > 0
      ? stored
      : null;
  }

  async setPath(webDir: string): Promise<void> {
    await LocalStorage.setItem(WEBAPP_PATH_STORAGE_KEY, webDir);
  }
}
