import { GENRES } from "@/constants";
import type { GameGenre } from "@/types";

export type ProjectDraftSearch = { prompt?: string; genre?: GameGenre };
export type ProjectAuthSearch = ProjectDraftSearch & { createProject?: true };

export function parseProjectDraftSearch(
  search: Record<string, unknown>,
): ProjectDraftSearch {
  const draft: ProjectDraftSearch = {};
  if (typeof search.prompt === "string") draft.prompt = search.prompt;
  const genre = GENRES.find((genre) => genre === search.genre);
  if (genre) draft.genre = genre;
  return draft;
}

export function parseProjectAuthSearch(
  search: Record<string, unknown>,
): ProjectAuthSearch {
  return search.createProject === true
    ? { ...parseProjectDraftSearch(search), createProject: true }
    : {};
}
