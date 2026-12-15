/** A generated project file as the Explorer receives it. */
export interface ProgramFile {
  path: string;
  content: string;
}

export interface ProgramScript {
  name: string;
  source: string;
}

/**
 * The parts of a generated game, grouped by how the runtime must load them,
 * in the order Roblox Studio would run them: ModuleScripts are registered first,
 * then server scripts, then client scripts.
 */
export interface GameProgram {
  modules: ProgramScript[];
  serverScripts: ProgramScript[];
  clientScripts: ProgramScript[];
}

const HEADER =
  /^--\s*(ModuleScript|ServerScript|Script|LocalScript)\s*:\s*([A-Za-z0-9_]+)/m;

/**
 * Sorts generated Luau files by the kind declared in their header comment
 * ("-- ModuleScript: Name (...)"). Files without a recognised header are
 * server scripts when their path says so, and client scripts otherwise.
 */
export function buildGameProgram(files: ProgramFile[]): GameProgram {
  const program: GameProgram = {
    modules: [],
    serverScripts: [],
    clientScripts: [],
  };
  const luau = files
    .filter((file) => /\.(lua|luau)$/i.test(file.path))
    .sort((a, b) => a.path.localeCompare(b.path));

  for (const file of luau) {
    const header = HEADER.exec(file.content);
    const kind = header?.[1];
    const name = header?.[2] ?? baseName(file.path);
    const script = { name, source: file.content };
    if (kind === "ModuleScript") {
      program.modules.push(script);
    } else if (kind === "LocalScript" || (!kind && /client/i.test(file.path))) {
      program.clientScripts.push(script);
    } else {
      program.serverScripts.push(script);
    }
  }
  return program;
}

export function isEmptyProgram(program: GameProgram): boolean {
  return (
    program.modules.length === 0 &&
    program.serverScripts.length === 0 &&
    program.clientScripts.length === 0
  );
}

function baseName(path: string): string {
  const file = path.split("/").pop() ?? path;
  return file.replace(/\.(server|client)?\.?(lua|luau)$/i, "") || "Script";
}
