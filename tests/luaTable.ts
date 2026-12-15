/** Calls a function stored in a Lua table, e.g. a module method, from a test. */
export function callLuaMethod(
  table: unknown,
  name: string,
  ...args: unknown[]
): unknown[] {
  const lookup = table as {
    get: (key: string) => { call: (...values: unknown[]) => unknown[] };
  };
  return lookup.get(name).call(table, ...args);
}
