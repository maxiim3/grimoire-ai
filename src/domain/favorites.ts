import { Prompt } from "./catalog";

export interface PartitionedPrompts {
  readonly favorites: readonly Prompt[];
  readonly others: readonly Prompt[];
}

export function toggleFavoriteId(
  favoriteIds: readonly string[],
  promptId: string,
): readonly string[] {
  if (favoriteIds.includes(promptId)) {
    return favoriteIds.filter((id) => id !== promptId);
  }
  return [...favoriteIds, promptId];
}

export function partitionPromptsByFavorites(
  prompts: readonly Prompt[],
  favoriteIds: readonly string[],
): PartitionedPrompts {
  const favoriteSet = new Set(favoriteIds);
  const favorites: Prompt[] = [];
  const others: Prompt[] = [];

  for (const prompt of prompts) {
    if (favoriteSet.has(prompt.id)) {
      favorites.push(prompt);
    } else {
      others.push(prompt);
    }
  }

  return { favorites, others };
}
