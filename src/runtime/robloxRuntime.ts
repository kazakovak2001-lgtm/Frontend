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
local wrappers = {}
local nextId = 0

local function linkChild(parentId, id)
  table.insert(nodes[parentId]._childIds, id)
end

local function unlinkChild(parentId, id)
  if parentId == nil then return end
  local children = nodes[parentId]._childIds
  for i, childId in ipairs(children) do
    if childId == id then
      table.remove(children, i)
      return
    end
  end
end

local function createNode(className)
  nextId += 1
  local id = nextId
  local data = {
    _id = id,
    _parentId = nil,
    _childIds = {},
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
    unlinkChild(data._parentId, id)
    data._parentId = nil
    data.Parent = nil
    hostDestroy(id)
    return "destroyed:" .. tostring(data.Name)
  end

  data.GetChildren = function(_self)
    local out = {}
    for _, childId in ipairs(data._childIds) do
      table.insert(out, wrappers[childId])
    end
    return out
  end

  data.FindFirstChild = function(_self, name)
    for _, childId in ipairs(data._childIds) do
      if nodes[childId].Name == name then
        return wrappers[childId]
      end
    end
    return nil
  end

  -- The browser runtime has no yielding, so a missing child is an error
  -- rather than a wait. Failing here is what makes the gap visible.
  data.WaitForChild = function(_self, name)
    local child = data.FindFirstChild(data, name)
    if child == nil then
      error("WaitForChild: '" .. tostring(name) .. "' is not under " .. tostring(data.Name) .. " (the browser runtime does not wait)")
    end
    return child
  end

  data.FindFirstChildOfClass = function(_self, className)
    for _, childId in ipairs(data._childIds) do
      if nodes[childId].ClassName == className then
        return wrappers[childId]
      end
    end
    return nil
  end

  data.IsA = function(_self, className)
    if className == "Instance" then return true end
    if className == "BasePart" then
      return data.ClassName == "Part" or data.ClassName == "SpawnLocation"
    end
    return data.ClassName == className
  end

  local wrapper = setmetatable({}, {
    __index = data,
    __newindex = function(_, key, value)
      if key == "Parent" then
        unlinkChild(data._parentId, id)
        if value ~= nil then
          data._parentId = value._id
          linkChild(value._id, id)
          hostSetParent(id, value._id)
        else
          data._parentId = nil
          hostSetParent(id, nil)
        end
        data.Parent = value
      else
        data[key] = value
      end
    end,
  })
  wrappers[id] = wrapper
  return wrapper
end

local function enumOf(names)
  local values = {}
  for _, name in ipairs(names) do
    values[name] = name
  end
  return values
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
Enum = {
  Material = enumOf({ "Plastic", "SmoothPlastic", "Neon", "Metal", "Wood", "Concrete", "Grass", "Slate", "Marble", "Brick", "Glass", "ForceField" }),
  PartType = enumOf({ "Ball", "Block", "Cylinder" }),
}
Instance = {
  new = createNode,
}

workspace = createNode("Workspace")
local serviceNodes = { Workspace = workspace }
for _, name in ipairs({ "Players", "ReplicatedStorage", "Lighting" }) do
  serviceNodes[name] = createNode(name)
end
game = {
  Workspace = workspace,
  GetService = function(_self, name)
    local service = serviceNodes[name]
    if service == nil then
      error("game:GetService('" .. tostring(name) .. "') is not supported by the browser runtime")
    end
    return service
  end,
}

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

  // Nodes under the workspace, depth first. Services such as Players are not part of the game world.
  const underWorkspace = (): TreeEntry[] => {
    const out: TreeEntry[] = [];
    const visit = (id: number) => {
      for (const childId of tree.get(id)?.childIds ?? []) {
        const child = tree.get(childId);
        if (!child || child.destroyed) continue;
        out.push(child);
        visit(childId);
      }
    };
    visit(workspaceId);
    return out;
  };

  return {
    nodes: async () => Promise.all(live().map(view)),
    gameNodes: async () => Promise.all(underWorkspace().map(view)),
    run: async (source, chunkName) => {
      const fn = state.loadstring(source, chunkName, true);
      const result = await fn();
      return Array.isArray(result) ? result : [result];
    },
    destroy: () => state.destroy(),
  };
}
