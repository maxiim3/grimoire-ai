import {
  SKILL_AGENT_LABELS,
  SKILL_DESCRIPTION_MODEL_LIMIT,
  SkillEntry,
} from "../../core/skills";

/** Déclencheurs résumés sur une ligne, visibles sans ouvrir le détail. */
export function formatTriggerSummary(
  skill: SkillEntry,
  maxLength = 90,
): string {
  if (skill.triggers.length === 0) {
    return "Aucun déclencheur dérivable";
  }
  const prefix = skill.triggerSource === "first-sentence" ? "Repli : " : "";
  const joined = `${prefix}${skill.triggers.join(" · ")}`;
  return joined.length > maxLength
    ? `${joined.slice(0, maxLength - 1).trimEnd()}…`
    : joined;
}

export function formatAgentList(skill: SkillEntry): string {
  return skill.agents.map((agent) => SKILL_AGENT_LABELS[agent]).join(" + ");
}

export function formatTruncationNotice(skill: SkillEntry): string | null {
  if (!skill.modelDescriptionTruncated) return null;
  return `Description coupée par l’agent : ${skill.modelDescriptionLength} caractères, seuls les ${SKILL_DESCRIPTION_MODEL_LIMIT} premiers sont vus par le modèle.`;
}

/**
 * SKILL.md complet pour le détail : le frontmatter passe dans un bloc YAML
 * pour rester lisible, le corps est rendu tel quel.
 */
export function buildSkillDetailMarkdown(skill: SkillEntry): string {
  const normalized = skill.markdown.replace(/\r\n/g, "\n");
  const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(normalized);
  const content = match
    ? `\`\`\`yaml\n${match[1]}\n\`\`\`\n\n${match[2] ?? ""}`
    : normalized;
  const notice = formatTruncationNotice(skill);
  return notice ? `> ${notice}\n\n${content}` : content;
}
