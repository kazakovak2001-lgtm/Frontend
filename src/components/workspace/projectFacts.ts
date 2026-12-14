/**
 * Facts the user chose when creating the project, for the workspace header.
 * Only values that are set are returned. A missing value is left out rather
 * than filled in, so the header never shows an invented fact.
 */
export function projectFacts(project: {
  gameType?: string;
  difficulty?: string;
  players?: string;
}): string[] {
  return [project.gameType, project.difficulty, project.players]
    .map((value) => (typeof value === "string" ? value.trim() : ""))
    .filter((value) => value.length > 0);
}
