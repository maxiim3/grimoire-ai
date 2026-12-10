import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const tempDir = mkdtempSync(path.join(os.tmpdir(), "grimoire-export-cli-"));

try {
  execFileSync(
    process.platform === "win32" ? "tsc.cmd" : "tsc",
    [
      "--module",
      "commonjs",
      "--moduleResolution",
      "node",
      "--target",
      "ES2022",
      "--esModuleInterop",
      "--skipLibCheck",
      "--outDir",
      tempDir,
      "scripts/export-raycast-snippets.ts",
    ],
    { stdio: "inherit" },
  );

  execFileSync(
    process.execPath,
    [
      path.join(tempDir, "scripts/export-raycast-snippets.js"),
      ...process.argv.slice(2),
    ],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        NODE_PATH: path.resolve(process.cwd(), "node_modules"),
      },
    },
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
