import { Color, List } from "@raycast/api";
import { getPromptFields } from "../application/render-prompt";
import { Prompt, TagId } from "../domain/catalog";
import { formatPromptPreviewMarkdown } from "./prompt-presentation";
import { getCategoryVisual, getTagColor } from "./sdlc-theme";

interface PromptDetailProps {
  readonly prompt: Prompt;
  readonly categoryLabel: string;
  readonly tagLabels: ReadonlyMap<TagId, string>;
}

export function PromptDetail({
  prompt,
  categoryLabel,
  tagLabels,
}: PromptDetailProps) {
  const fields = getPromptFields(prompt);
  const categoryVisual = getCategoryVisual(prompt.category);

  return (
    <List.Item.Detail
      markdown={formatPromptPreviewMarkdown(prompt)}
      metadata={
        <List.Item.Detail.Metadata>
          <List.Item.Detail.Metadata.Label
            title="Phase SDLC"
            icon={{
              source: categoryVisual.icon,
              tintColor: categoryVisual.color,
            }}
            text={{ value: categoryLabel, color: categoryVisual.color }}
          />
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
          ) : null}
          {prompt.contextTags.length > 0 ? (
            <List.Item.Detail.Metadata.Label
              title="Contextes"
              text={prompt.contextTags.join(" · ")}
            />
          ) : null}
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
          ) : null}
        </List.Item.Detail.Metadata>
      }
    />
  );
}
