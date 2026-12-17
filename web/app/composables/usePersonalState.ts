import { computed, ref, type ComputedRef, type Ref } from "vue";
import {
  isFavoriteId,
  recordFrecencyVisit,
  resetFrecencyRanking,
  toggleFavoriteId,
  type FrecencyMap,
} from "~/domain/favorites-frecency";
import {
  createPersonalStateStore,
  type PersonalStateStore,
} from "~/infrastructure/personal-state-store";

export interface PersonalStateOptions {
  readonly store?: PersonalStateStore;
  readonly isClient?: boolean;
}

export interface PersonalStateApi {
  readonly hydrated: Ref<boolean>;
  readonly favoriteIds: Ref<readonly string[]>;
  readonly frecency: Ref<FrecencyMap>;
  readonly favoriteCount: ComputedRef<number>;
  readonly hasFrecency: ComputedRef<boolean>;
  hydrate(): void;
  isFavorite(promptId: string): boolean;
  toggleFavorite(promptId: string): void;
  recordCopy(promptId: string, now?: number): void;
  resetRanking(): void;
}

export function createPersonalState(
  options: PersonalStateOptions = {},
): PersonalStateApi {
  const isClient = options.isClient ?? import.meta.client;
  let store: PersonalStateStore | null = options.store ?? null;

  const hydrated = ref(false);
  const favoriteIds = ref<readonly string[]>([]);
  const frecency = ref<FrecencyMap>({});

  const favoriteCount = computed(() => favoriteIds.value.length);
  const hasFrecency = computed(() => Object.keys(frecency.value).length > 0);

  function ensureStore(): PersonalStateStore | null {
    if (!isClient) {
      return null;
    }
    if (!store) {
      store = createPersonalStateStore();
    }
    return store;
  }

  function hydrate(): void {
    const activeStore = ensureStore();
    if (!activeStore) {
      return;
    }
    favoriteIds.value = activeStore.loadFavorites();
    frecency.value = activeStore.loadFrecency();
    hydrated.value = true;
  }

  function isFavorite(promptId: string): boolean {
    return isFavoriteId(favoriteIds.value, promptId);
  }

  function toggleFavorite(promptId: string): void {
    const next = toggleFavoriteId(favoriteIds.value, promptId);
    favoriteIds.value = next;
    ensureStore()?.saveFavorites(next);
  }

  function recordCopy(promptId: string, now?: number): void {
    const next = recordFrecencyVisit(frecency.value, promptId, now);
    frecency.value = next;
    ensureStore()?.saveFrecency(next);
  }

  function resetRanking(): void {
    const next = resetFrecencyRanking();
    frecency.value = next;
    ensureStore()?.clearFrecency();
  }

  return {
    hydrated,
    favoriteIds,
    frecency,
    favoriteCount,
    hasFrecency,
    hydrate,
    isFavorite,
    toggleFavorite,
    recordCopy,
    resetRanking,
  };
}

let clientPersonalState: PersonalStateApi | null = null;

export function usePersonalState(): PersonalStateApi {
  if (import.meta.server) {
    return createPersonalState({ isClient: false });
  }
  if (!clientPersonalState) {
    clientPersonalState = createPersonalState({ isClient: true });
  }
  return clientPersonalState;
}
