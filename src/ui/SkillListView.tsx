import {
  Action,
  ActionPanel,
  Color,
  Detail,
  Icon,
  Keyboard,
  List,
} from "@raycast/api";
import { useMemo, useState } from "react";
import {
  SKILL_AGENT_LABELS,
  SKILL_MODE_LABELS,
  SKILL_ORIGIN_LABELS,
  SkillAgentId,
  SkillEntry,
  SkillInventory,
  SkillInvocationMode,
  searchSkills,
} from "../../core/skills";
import {
  buildSkillDetailMarkdown,
  formatTriggerSummary,
} from "./skill-presentation";

const AGENT_COLORS: Readonly<Record<SkillAgentId, Color>> = {
  "claude-code": Color.Orange,
  antigravity: Color.Blue,
};
const AGENT_SHORT: Readonly<Record<SkillAgentId, string>> = {
  "claude-code": "Claude",
  antigravity: "Antigravity",
};
const MODE_COLORS: Readonly<Record<SkillInvocationMode, Color>> = {
  automatic: Color.Green,
  manual: Color.Yellow,
  disabled: Color.SecondaryText,
};

interface SkillListViewProps {
  readonly inventory: SkillInventory | null;
  readonly isLoading: boolean;
  readonly errorMessage: string | null;
  readonly onReload: () => void;
}

function buildAccessories(skill: SkillEntry): List.Item.Accessory[] {
  const accessories: List.Item.Accessory[] = [];
  if (skill.divergent) {
    accessories.push({
      tag: { value: "Divergent", color: Color.Red },
      tooltip: "Plusieurs copies de ce skill ont un contenu différent",
    });
  }
  if (skill.mode !== "automatic") {
    accessories.push({
      tag: {
        value: SKILL_MODE_LABELS[skill.mode],
        color: MODE_COLORS[skill.mode],
      },
    });
  }
  for (const agent of skill.agents) {
    const disabled = skill.disabledFor.includes(agent);
    accessories.push({
      tag: {
        value: AGENT_SHORT[agent],
        color: disabled ? Color.SecondaryText : AGENT_COLORS[agent],
      },
      tooltip: disabled
        ? `${SKILL_AGENT_LABELS[agent]} : coupé par skillOverrides`
        : SKILL_AGENT_LABELS[agent],
    });
  }
  return accessories;
}

function SkillDetail({ skill }: { readonly skill: SkillEntry }) {
  return (
    <Detail
      navigationTitle={skill.name}
      markdown={buildSkillDetailMarkdown(skill)}
      metadata={
        <Detail.Metadata>
          <Detail.Metadata.TagList title="Agents">
            {skill.agents.map((agent) => (
              <Detail.Metadata.TagList.Item
                key={agent}
                text={SKILL_AGENT_LABELS[agent]}
                color={AGENT_COLORS[agent]}
              />
            ))}
          </Detail.Metadata.TagList>
          <Detail.Metadata.Label
            title="Mode"
            text={SKILL_MODE_LABELS[skill.mode]}
          />
          {skill.disabledFor.length > 0 && skill.mode !== "disabled" ? (
            <Detail.Metadata.Label
              title="Coupé pour"
              text={skill.disabledFor
                .map((a) => SKILL_AGENT_LABELS[a])
                .join(", ")}
            />
          ) : null}
          {skill.divergent ? (
            <Detail.Metadata.Label title="Copies" text="Divergentes" />
          ) : null}
          <Detail.Metadata.Separator />
          {skill.triggers.length > 0 ? (
            skill.triggers.map((trigger, index) => (
              <Detail.Metadata.Label
                key={`${index}-${trigger}`}
                title={
                  index === 0
                    ? skill.triggerSource === "first-sentence"
                      ? "Déclencheurs (repli)"
                      : "Déclencheurs"
                    : ""
                }
                text={trigger}
              />
            ))
          ) : (
            <Detail.Metadata.Label title="Déclencheurs" text="Aucun" />
          )}
          <Detail.Metadata.Separator />
          {skill.copies.map((copy) => (
            <Detail.Metadata.Label
              key={`${copy.agent}-${copy.path}`}
              title={`${SKILL_ORIGIN_LABELS[copy.origin]} → ${SKILL_AGENT_LABELS[copy.agent]}`}
              text={copy.path}
            />
          ))}
        </Detail.Metadata>
      }
      actions={
        <ActionPanel>
          <Action.ShowInFinder path={skill.path} />
          <Action.Open title="Ouvrir SKILL.md" target={skill.path} />
          <Action.CopyToClipboard title="Copier le nom" content={skill.name} />
        </ActionPanel>
      }
    />
  );
}

export function SkillListView({
  inventory,
  isLoading,
  errorMessage,
  onReload,
}: SkillListViewProps) {
  const [searchText, setSearchText] = useState("");
  const skills = useMemo(
    () => (inventory ? searchSkills(inventory.skills, searchText) : []),
    [inventory, searchText],
  );

  return (
    <List
      isLoading={isLoading}
      filtering={false}
      onSearchTextChange={setSearchText}
      searchBarPlaceholder="Rechercher un skill, un déclencheur, un agent…"
    >
      {errorMessage ? (
        <List.EmptyView
          icon={Icon.ExclamationMark}
          title="Lecture des skills impossible"
          description={errorMessage}
        />
      ) : (
        <List.EmptyView
          icon={Icon.MagnifyingGlass}
          title="Aucun skill"
          description="Aucun skill installé ne correspond."
        />
      )}
      {skills.map((skill) => (
        <List.Item
          key={skill.name}
          title={skill.name}
          subtitle={formatTriggerSummary(skill)}
          icon={
            skill.mode === "disabled"
              ? { source: Icon.CircleDisabled, tintColor: Color.SecondaryText }
              : { source: Icon.Book, tintColor: MODE_COLORS[skill.mode] }
          }
          accessories={buildAccessories(skill)}
          actions={
            <ActionPanel>
              <Action.Push
                title="Voir SKILL.md"
                icon={Icon.Document}
                target={<SkillDetail skill={skill} />}
              />
              <Action.ShowInFinder path={skill.path} />
              <Action.CopyToClipboard
                title="Copier le nom"
                content={skill.name}
              />
              <Action
                title="Relire les dossiers"
                icon={Icon.ArrowClockwise}
                shortcut={Keyboard.Shortcut.Common.Refresh}
                onAction={onReload}
              />
            </ActionPanel>
          }
        />
      ))}
    </List>
  );
}
