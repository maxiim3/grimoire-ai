import { describe, expect, it } from "vitest";
import { SkillEntry } from "../core/skills";
import {
  buildSkillDetailMarkdown,
  formatTriggerSummary,
} from "../src/ui/skill-presentation";

function entry(overrides: Partial<SkillEntry> = {}): SkillEntry {
  return {
    name: "jq",
    description: "d",
    modelDescription: "d",
    modelDescriptionTruncated: false,
    modelDescriptionLength: 1,
    triggers: ["Use when JSON"],
    triggerSource: "description",
    mode: "automatic",
    agents: ["claude-code"],
    disabledFor: [],
    origins: ["claude-user"],
    divergent: false,
    copies: [],
    path: "/x/SKILL.md",
    markdown: "---\nname: jq\n---\n\n# Corps\n",
    ...overrides,
  };
}

describe("skill presentation", () => {
  it("summarizes triggers on one line, or says none", () => {
    expect(formatTriggerSummary(entry({ triggers: ["a", "b"] }))).toBe("a · b");
    expect(formatTriggerSummary(entry({ triggers: [] }))).toBe(
      "Aucun déclencheur dérivable",
    );
    expect(
      formatTriggerSummary(
        entry({ triggers: ["Lire des PDF"], triggerSource: "first-sentence" }),
      ),
    ).toBe("Repli : Lire des PDF");
    expect(
      formatTriggerSummary(entry({ triggers: ["x".repeat(200)] }), 10),
    ).toHaveLength(10);
  });

  it("renders the full SKILL.md with frontmatter as YAML and flags truncation", () => {
    expect(buildSkillDetailMarkdown(entry())).toBe(
      "```yaml\nname: jq\n```\n\n\n# Corps\n",
    );
    const truncated = buildSkillDetailMarkdown(
      entry({ modelDescriptionTruncated: true, modelDescriptionLength: 2000 }),
    );
    expect(truncated.startsWith("> Description coupée")).toBe(true);
    expect(truncated).toContain("2000 caractères");
  });
});
