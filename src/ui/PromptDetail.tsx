import { Color, List } from "@raycast/api";
import { Prompt, TagId } from "../domain/catalog";
import { extractPromptFields } from "../domain/fields";

interface PromptDetailProps {
  readonly prompt: Prompt;
  readonly categoryLabel: string;
  readonly tagLabels: ReadonlyMap<TagId, string>;
}

function getTagColor(tagId: TagId): Color {
  switch (tagId) {
    case "essentiel":
      return Color.Yellow;
    case "sans-modif":
      return Color.Blue;
    case "session-neuve":
      return Color.Purple;
    default:
      return Color.SecondaryText;
  }
}

export function PromptDetail({
  prompt,
  categoryLabel,
  tagLabels,
}: PromptDetailProps) {
  const fields = extractPromptFields(prompt.content);

  return (
    <List.Item.Detail
      markdown={prompt.content}
      metadata={
        <List.Item.Detail.Metadata>
          <List.Item.Detail.Metadata.Label
            title="Usage"
            text={prompt.usageNote}
          />
          <List.Item.Detail.Metadata.Label
            title="Catégorie"
            text={categoryLabel}
          />
          <List.Item.Detail.Metadata.Label
            title="Mot-clé"
            text={prompt.keyword}
          />
          <List.Item.Detail.Metadata.Separator />
          {prompt.tags.length > 0 ? (
            <List.Item.Detail.Metadata.TagList title="Tags">
              {prompt.tags.map((tagId) => (
                <List.Item.Detail.Metadata.TagList.Item
                  key={tagId}
                  text={tagLabels.get(tagId) ?? tagId}
                  color={getTagColor(tagId)}
                />
              ))}
            </List.Item.Detail.Metadata.TagList>
          ) : (
            <List.Item.Detail.Metadata.Label title="Tags" text="Aucun" />
          )}
          {fields.length > 0 ? (
            <List.Item.Detail.Metadata.TagList title="Champs">
              {fields.map((field) => (
                <List.Item.Detail.Metadata.TagList.Item
                  key={field}
                  text={`{{${field}}}`}
                  color={Color.Orange}
                />
              ))}
            </List.Item.Detail.Metadata.TagList>
          ) : (
            <List.Item.Detail.Metadata.Label
              title="Champs"
              text="Aucun (collage direct)"
            />
          )}
        </List.Item.Detail.Metadata>
      }
    />
  );
}
