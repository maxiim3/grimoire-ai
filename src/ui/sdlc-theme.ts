import { Color, Icon } from "@raycast/api";
import { CategoryId, TagId } from "../domain/catalog";

export interface CategoryVisual {
  readonly icon: Icon;
  readonly color: Color;
}

const DEFAULT_CATEGORY_VISUAL: CategoryVisual = {
  icon: Icon.Document,
  color: Color.SecondaryText,
};

const CATEGORY_VISUALS: Readonly<Record<string, CategoryVisual>> = {
  decouverte: { icon: Icon.Compass, color: Color.Blue },
  cadrage: { icon: Icon.SpeechBubble, color: Color.Purple },
  planification: { icon: Icon.Map, color: Color.Magenta },
  lecture: { icon: Icon.Book, color: Color.SecondaryText },
  implementation: { icon: Icon.Hammer, color: Color.Green },
  refactoring: { icon: Icon.Wand, color: Color.Yellow },
  tests: { icon: Icon.CheckCircle, color: Color.Green },
  debug: { icon: Icon.Bug, color: Color.Red },
  relecture: { icon: Icon.Eye, color: Color.Orange },
  contexte: { icon: Icon.Clock, color: Color.Blue },
  automatisation: { icon: Icon.Bolt, color: Color.Purple },
};

export function getCategoryVisual(categoryId: CategoryId): CategoryVisual {
  return CATEGORY_VISUALS[categoryId] ?? DEFAULT_CATEGORY_VISUAL;
}

export function getTagColor(tagId: TagId): Color {
  switch (tagId) {
    case "essentiel":
      return Color.Yellow;
    case "sans-modif":
      return Color.Blue;
    case "session-neuve":
      return Color.Purple;
    case "skill":
      return Color.Green;
    default:
      return Color.SecondaryText;
  }
}
