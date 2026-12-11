import { environment } from "@raycast/api";
import path from "node:path";
import { useMemo } from "react";
import { WebappManager } from "./application/webapp-manager";
import { RaycastWebappPathStore } from "./infrastructure/webapp-path-store";
import {
  NodeWebappServerController,
  PnpmWebappCommandRunner,
} from "./infrastructure/webapp-process-controller";
import { WebappManagerView } from "./ui/WebappManagerView";

export default function LaunchWebappCommand() {
  const manager = useMemo(() => {
    const stateFilePath = path.join(
      environment.supportPath,
      "webapp-server.json",
    );
    const serverScriptPath = path.join(
      environment.assetsPath,
      "webapp-server.mjs",
    );

    return new WebappManager({
      pathStore: new RaycastWebappPathStore(),
      commandRunner: new PnpmWebappCommandRunner(),
      serverController: new NodeWebappServerController({
        stateFilePath,
        serverScriptPath,
      }),
    });
  }, []);

  return <WebappManagerView manager={manager} />;
}
