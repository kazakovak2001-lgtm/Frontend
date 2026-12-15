/**
 * Browser runtime for generated Roblox games (phase 1).
 *
 * Luau runs through luau-web. A small Luau prelude, owned by this runtime and
 * not by the game, provides Instance.new, Vector3, Color3 and the workspace.
 * Nodes are Luau tables whose __newindex reports writes to JavaScript by numeric
 * id, because luau-web does not reflect Luau writes back into JavaScript objects.
 * JavaScript keeps the tree structure and reads properties through a snapshot
 * function that returns only primitives.
 *
 * Anything outside this surface is not provided. A script that uses it fails
 * with a Luau error instead of silently doing nothing.
 */
import { LuauState } from "luau-web";

export interface NodeView {
  id: number;
  className: string;
  name: string;
  parentId: number | null;
  childIds: number[];
  position: { x: number; y: number; z: number };
  size: { x: number; y: number; z: number };
  color: { r: number; g: number; b: number };
  transparency: number;
  anchored: boolean;
}

export interface RuntimeSession {
  /** Every live node, including the workspace. */
  nodes: () => Promise<NodeView[]>;
  /** Live nodes below the workspace. */
  gameNodes: () => Promise<NodeView[]>;
  run: (source: string, chunkName: string) => Promise<unknown[]>;
  destroy: () => void;
}

interface TreeEntry {
  id: number;
  className: string;
  parentId: number | null;
  childIds: number[];
  destroyed: boolean;
}

const PART_CLASSES = new Set(["Part", "SpawnLocation"]);

export function isPart(node: Pick<NodeView, "className">): boolean {
  return PART_CLASSES.has(node.className);
}

const PRELUDE = `
local nodes = {}
local nextId = 0

local function createNode(className)
  nextId += 1
  local id = nextId
  local data = {
    _id = id,
    ClassName = className,
    Name = className,
    Position = { X = 0, Y = 0, Z = 0 },
    Size = { X = 1, Y = 1, Z = 1 },
    Color = { R = 1, G = 1, B = 1 },
    Transparency = 0,
    Anchored = true,
  }
  nodes[id] = data
  hostCreate(id, className)
  data.Destroy = function(_self)
    hostDestroy(id)
    return "destroyed:" .. tostring(data.Name)
  end
  return setmetatable({}, {
    __index = data,
    __newindex = function(_, key, value)
      if key == "Parent" then
        data.Parent = value
        if value ~= nil then
          hostSetParent(id, value._id)
        else
          hostSetParent(id, nil)
        end
      else
        data[key] = value
      end
    end,
  })
end

Vector3 = {
  new = function(x, y, z)
    return { X = x or 0, Y = y or 0, Z = z or 0 }
  end,
}
Color3 = {
  new = function(r, g, b)
    return { R = r or 1, G = g or 1, B = b or 1 }
  end,
  fromRGB = function(r, g, b)
    return { R = r / 255, G = g / 255, B = b / 255 }
  end,
}
Instance = {
  new = createNode,
}
workspace = createNode("Workspace")

local function snapshot(id)
  local d = nodes[id]
  return d.Name, d.ClassName, d.Position.X, d.Position.Y, d.Position.Z,
    d.Size.X, d.Size.Y, d.Size.Z, d.Color.R, d.Color.G, d.Color.B,
    d.Transparency, d.Anchored
end
return snapshot, workspace._id
`;

/**
 * Starts a session. Luau calls are awaited because luau-web runs them
 * asynchronously. Node properties are read through the snapshot function.
 */
export async function createRuntimeSession(): Promise<RuntimeSession> {
  const tree = new Map<number, TreeEntry>();

  const hostCreate = (id: number, className: string) => {
    tree.set(id, {
      id,
      className: String(className),
      parentId: null,
      childIds: [],
      destroyed: false,
    });
    return true;
  };

  const detach = (id: number) => {
    const entry = tree.get(id);
    if (!entry || entry.parentId === null) return;
    const previous = tree.get(entry.parentId);
    if (previous) {
      previous.childIds = previous.childIds.filter((child) => child !== id);
    }
    entry.parentId = null;
  };

  const hostSetParent = (id: number, parentId: number | null) => {
    const entry = tree.get(id);
    if (!entry) return true;
    detach(id);
    if (parentId === null || parentId === undefined) return true;
    entry.parentId = parentId;
    const next = tree.get(parentId);
    if (next) next.childIds = [...next.childIds, id];
    return true;
  };

  const hostDestroy = (id: number) => {
    const entry = tree.get(id);
    if (!entry) return true;
    detach(id);
    entry.destroyed = true;
    return true;
  };

  const state = await LuauState.createAsync({
    hostCreate,
    hostSetParent,
    hostDestroy,
  });
  const [snapshotFn, workspaceId] = await state.loadstring(
    PRELUDE,
    "prelude",
    true,
  )();
  const snapshot = snapshotFn as (id: number) => Promise<unknown[]>;

  const view = async (entry: TreeEntry): Promise<NodeView> => {
    const [name, , px, py, pz, sx, sy, sz, r, g, b, transparency, anchored] =
      await snapshot(entry.id);
    return {
      id: entry.id,
      className: entry.className,
      name: String(name),
      parentId: entry.parentId,
      childIds: [...entry.childIds],
      position: { x: Number(px), y: Number(py), z: Number(pz) },
      size: { x: Number(sx), y: Number(sy), z: Number(sz) },
      color: { r: Number(r), g: Number(g), b: Number(b) },
      transparency: Number(transparency),
      anchored: Boolean(anchored),
    };
  };

  const live = () => [...tree.values()].filter((entry) => !entry.destroyed);

  return {
    nodes: async () => Promise.all(live().map(view)),
    gameNodes: async () =>
      Promise.all(
        live()
          .filter((entry) => entry.id !== workspaceId)
          .map(view),
      ),
    run: async (source, chunkName) => {
      const fn = state.loadstring(source, chunkName, true);
      const result = await fn();
      return Array.isArray(result) ? result : [result];
    },
    destroy: () => state.destroy(),
  };
}
