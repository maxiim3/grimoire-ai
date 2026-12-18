import type { SkillEntry, SkillSnapshot } from "../../../core/skills";
import { SKILL_SNAPSHOT_FILENAME } from "../../../core/skills";

export type SkillSnapshotState =
  | { readonly status: "absent" }
  | { readonly status: "invalid"; readonly reason: string }
  | { readonly status: "ready"; readonly snapshot: SkillSnapshot };

type FetchLike = (url: string) => Promise<{
  readonly ok: boolean;
  readonly status: number;
  readonly headers?: { get(name: string): string | null };
  text(): Promise<string>;
}>;

function isSkillEntry(value: unknown): value is SkillEntry {
  if (!value || typeof value !== "object") return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.name === "string" &&
    typeof entry.description === "string" &&
    Array.isArray(entry.triggers) &&
    Array.isArray(entry.agents) &&
    typeof entry.mode === "string" &&
    typeof entry.markdown === "string"
  );
}

export function parseSkillSnapshot(raw: string): SkillSnapshotState {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    // Un serveur statique peut renvoyer la page 200.html à la place du JSON absent.
    return { status: "absent" };
  }
  if (!data || typeof data !== "object") {
    return { status: "invalid", reason: "Instantané illisible." };
  }
  const snapshot = data as Partial<SkillSnapshot>;
  if (snapshot.version !== 1 || !Array.isArray(snapshot.skills)) {
    return { status: "invalid", reason: "Version d'instantané inconnue." };
  }
  if (!snapshot.skills.every(isSkillEntry)) {
    return { status: "invalid", reason: "Entrée de skill malformée." };
  }
  return { status: "ready", snapshot: snapshot as SkillSnapshot };
}

/** Charge l'instantané local ; absent (404, réseau, HTML de repli) → état vide. */
export async function loadSkillSnapshot(
  fetchFn: FetchLike,
  baseURL: string,
): Promise<SkillSnapshotState> {
  try {
    const response = await fetchFn(`${baseURL}${SKILL_SNAPSHOT_FILENAME}`);
    if (!response.ok) return { status: "absent" };
    const contentType = response.headers?.get("content-type") ?? "";
    if (contentType.includes("text/html")) return { status: "absent" };
    return parseSkillSnapshot(await response.text());
  } catch {
    return { status: "absent" };
  }
}

/** Le lien vers /skills n'apparaît que si la build embarque l'instantané. */
export function isSkillsLinkVisible(publicConfig: {
  readonly skillsSnapshotAvailable?: unknown;
}): boolean {
  return publicConfig.skillsSnapshotAvailable === true;
}
