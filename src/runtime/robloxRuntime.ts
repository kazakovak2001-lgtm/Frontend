/**
 * Browser runtime for generated Roblox games (phase 1).
 *
 * Luau runs through @luau-rs/luau (upstream Luau v739 built to WebAssembly). A small Luau prelude, owned by this runtime and
 * not by the game, provides Instance.new, Vector3, Color3 and the workspace.
 * Nodes are Luau tables whose __newindex reports writes to JavaScript by numeric
 * id, because luau-web does not reflect Luau writes back into JavaScript objects.
 * JavaScript keeps the tree structure and reads properties through a snapshot
 * function that returns only primitives.
 *
 * Anything outside this surface is not provided. A script that uses it fails
 * with a Luau error instead of silently doing nothing.
 */
import { Lua } from "@luau-rs/luau";
import type { GuiElement } from "./guiLayout.ts";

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
  canCollide: boolean;
}

export interface RuntimeSession {
  /** Every live node, including the workspace. */
  nodes: () => Promise<NodeView[]>;
  /** Live nodes below the workspace. */
  gameNodes: () => Promise<NodeView[]>;
  /** Every GUI element below a ScreenGui, parents before children. */
  gui: () => Promise<GuiElement[]>;
  /** Adds a ModuleScript under ReplicatedStorage and runs it once; require(...) returns its value. */
  addModule: (name: string, source: string) => Promise<void>;
  run: (source: string, chunkName: string) => Promise<unknown[]>;
  /** Moves the simulated character; parts it newly overlaps get their Touched event. */
  /** Adds a player; the first one joined is the LocalPlayer and gets a character. */
  join: (name: string) => Promise<void>;
  moveCharacter: (x: number, y: number, z: number) => Promise<void>;
  /** Current position of the LocalPlayer's character. */
  characterPosition: () => Promise<{ x: number; y: number; z: number }>;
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
const TOUCH_MARGIN = 0.05;
/** The root part is the torso; the legs reach this far below it. */
const LEG_LENGTH = 2;

export function isPart(node: Pick<NodeView, "className">): boolean {
  return PART_CLASSES.has(node.className);
}

const PRELUDE = `
local nodes = {}
local wrappers = {}
local nextId = 0

local function createSignal()
  local handlers = {}
  local signal = {}
  signal.Connect = function(_self, fn)
    table.insert(handlers, fn)
    local connection = {}
    connection.Disconnect = function(_c)
      for i, h in ipairs(handlers) do
        if h == fn then
          table.remove(handlers, i)
          return
        end
      end
    end
    return connection
  end
  signal._fire = function(...)
    local copy = {}
    for i, h in ipairs(handlers) do copy[i] = h end
    for _, h in ipairs(copy) do h(...) end
  end
  return signal
end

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

-- Default properties for GUI classes, applied when the node is created.
local guiDefaults = {
  ScreenGui = { ResetOnSpawn = true, Enabled = true },
  Frame = {
    BackgroundColor3 = { R = 1, G = 1, B = 1 },
    BackgroundTransparency = 0,
    BorderSizePixel = 1,
    Visible = true,
  },
  TextLabel = {
    Text = "",
    TextColor3 = { R = 1, G = 1, B = 1 },
    TextSize = 14,
    Font = "SourceSans",
    TextXAlignment = "Center",
    TextYAlignment = "Center",
    BackgroundTransparency = 1,
    Visible = true,
  },
}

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
    CanCollide = true,
  }
  for key, value in pairs(guiDefaults[className] or {}) do
    data[key] = value
  end
  nodes[id] = data
  hostCreate(id, className)
  data.Touched = createSignal()
  if className == "Humanoid" then
    data.Died = createSignal()
  end
  if className == "RemoteEvent" then
    -- One session plays both sides, so a server fire reaches client handlers and
    -- a client fire reaches server handlers.
    data.OnClientEvent = createSignal()
    data.OnServerEvent = createSignal()
    data.FireClient = function(_self, _player, ...)
      data.OnClientEvent._fire(...)
    end
    data.FireAllClients = function(_self, ...)
      data.OnClientEvent._fire(...)
    end
    data.FireServer = function(_self, ...)
      data.OnServerEvent._fire(game:GetService("Players").LocalPlayer, ...)
    end
  end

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

  data.FindFirstAncestorOfClass = function(_self, className)
    local parentId = data._parentId
    while parentId ~= nil do
      local ancestor = nodes[parentId]
      if ancestor.ClassName == className then
        return wrappers[parentId]
      end
      parentId = ancestor._parentId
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
    __index = function(_, key)
      if key == "CFrame" then
        return CFrame.new(data.Position.X, data.Position.Y, data.Position.Z)
      end
      return data[key]
    end,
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
Enum.Font = enumOf({ "SourceSans", "SourceSansBold", "SourceSansSemibold", "Gotham", "GothamBold", "Arcade" })
Enum.TextXAlignment = enumOf({ "Left", "Center", "Right" })
Enum.TextYAlignment = enumOf({ "Top", "Center", "Bottom" })
Enum.NormalId = enumOf({ "Front", "Back", "Top", "Bottom", "Left", "Right" })
Enum.ZIndexBehavior = enumOf({ "Sibling", "Global" })
UDim2 = {
  new = function(xScale, xOffset, yScale, yOffset)
    return {
      X = { Scale = xScale or 0, Offset = xOffset or 0 },
      Y = { Scale = yScale or 0, Offset = yOffset or 0 },
    }
  end,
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

-- Players, characters and CFrame. The host adds players with joinPlayer; the
-- first player joined is the LocalPlayer.
local players = serviceNodes.Players
local playerList = {}
local localRoot = nil
players.PlayerAdded = createSignal()
players.PlayerRemoving = createSignal()
players.CharacterAutoRespawn = true
players.RespawnTime = 5

players.GetPlayers = function(_self)
  local out = {}
  for _, p in ipairs(playerList) do
    table.insert(out, p)
  end
  return out
end

players.GetPlayerFromCharacter = function(_self, character)
  for _, p in ipairs(playerList) do
    if p.Character == character then
      return p
    end
  end
  return nil
end

local CFrameMeta = {}
CFrameMeta.__mul = function(a, b)
  return CFrame.new(
    a.Position.X + b.Position.X,
    a.Position.Y + b.Position.Y,
    a.Position.Z + b.Position.Z
  )
end
CFrame = {
  new = function(x, y, z)
    return setmetatable({ Position = Vector3.new(x or 0, y or 0, z or 0) }, CFrameMeta)
  end,
}

local function spawnCharacter(player)
  local character = createNode("Model")
  character.Name = player.Name

  local root = createNode("Part")
  root.Name = "HumanoidRootPart"
  root.Size = Vector3.new(2, 2, 1)
  root.Position = Vector3.new(0, 3, 0)
  root.Parent = character

  local humanoid = createNode("Humanoid")
  humanoid.Name = "Humanoid"
  humanoid.Health = 100
  humanoid.MaxHealth = 100
  humanoid.WalkSpeed = 16
  humanoid.JumpPower = 50
  humanoid.Parent = character

  character.PivotTo = function(_self, cf)
    root.Position = Vector3.new(cf.Position.X, cf.Position.Y, cf.Position.Z)
  end

  character.Parent = workspace
  player.Character = character
  player.CharacterAdded._fire(character)
  return root
end

local function joinPlayer(name)
  local player = createNode("Player")
  player.Name = name
  player.UserId = #playerList + 1
  player.CharacterAdded = createSignal()
  player.Parent = players

  local gui = createNode("PlayerGui")
  gui.Parent = player

  table.insert(playerList, player)
  if players.LocalPlayer == nil then
    players.LocalPlayer = player
  end
  players.PlayerAdded._fire(player)

  local root = spawnCharacter(player)
  if player == players.LocalPlayer then
    localRoot = root
  end
end

-- Touch simulation moves the local character's HumanoidRootPart.
local function moveProbe(x, y, z)
  if localRoot == nil then
    error("moveCharacter: no local character, join a player first")
  end
  localRoot.Position = Vector3.new(x, y, z)
end

local function probeIdOf()
  if localRoot == nil then
    return nil
  end
  return localRoot._id
end

local function fireTouched(partId, otherId)
  nodes[partId].Touched._fire(wrappers[otherId])
end

-- Scheduler for task.spawn / task.delay / task.wait. Spawned coroutines yield the
-- time they want to wake up at; tick() resumes the ones that are due and returns
-- the next wake time, or nil when nothing is waiting.
local tasks = {}

local function now()
  return hostNow()
end

local currentTask = nil

local function resumeNow(co, ...)
  local previous = currentTask
  currentTask = co
  local ok, yielded = coroutine.resume(co, ...)
  currentTask = previous
  if not ok then
    error(yielded, 0)
  end
  if coroutine.status(co) ~= "dead" then
    table.insert(tasks, { co = co, wake = yielded })
  end
end

task = {}
task.wait = function(seconds)
  local wait = seconds or (1 / 60)
  if currentTask ~= nil then
    coroutine.yield(now() + wait)
  else
    -- Main chunk: block the script until the time has passed.
    hostWait(wait)
  end
  return wait
end

task.spawn = function(fn, ...)
  resumeNow(coroutine.create(fn), ...)
end

task.delay = function(seconds, fn, ...)
  local args = { ... }
  task.spawn(function()
    task.wait(seconds)
    fn(table.unpack(args))
  end)
end

local function tick()
  local t = now()
  local pending = tasks
  tasks = {}
  for _, entry in ipairs(pending) do
    if entry.wake <= t then
      resumeNow(entry.co)
    else
      table.insert(tasks, entry)
    end
  end
  local nextWake = nil
  for _, entry in ipairs(tasks) do
    if nextWake == nil or entry.wake < nextWake then
      nextWake = entry.wake
    end
  end
  return nextWake
end

local function number(value)
  if type(value) == "number" then
    return value
  end
  return 0
end

-- Primitive view of a GUI node. UDim2 values are read as scale and offset pairs;
-- anything else in those slots reads as zero.
local function udim(value)
  if type(value) == "table" and type(value.X) == "table" and type(value.Y) == "table" then
    return number(value.X.Scale), number(value.X.Offset), number(value.Y.Scale), number(value.Y.Offset)
  end
  return 0, 0, 0, 0
end

local function guiSnapshot(id)
  local d = nodes[id]
  local text = d.Text
  if type(text) ~= "string" then
    text = ""
  end
  local tc = d.TextColor3 or { R = 1, G = 1, B = 1 }
  local bc = d.BackgroundColor3 or { R = 1, G = 1, B = 1 }
  local sxs, sxo, sys, syo = udim(d.Size)
  local pxs, pxo, pys, pyo = udim(d.Position)
  return text, number(tc.R), number(tc.G), number(tc.B), number(d.TextSize),
    tostring(d.Font or ""), tostring(d.TextXAlignment or "Center"), tostring(d.TextYAlignment or "Center"),
    number(bc.R), number(bc.G), number(bc.B), number(d.BackgroundTransparency), d.Visible ~= false,
    sxs, sxo, sys, syo, pxs, pxo, pys, pyo
end

-- Module registry. Modules are run once by the host, in dependency order, and their
-- return values are stored here; require(script) returns the stored value.
__modules = {}
require = function(node)
  local value = __modules[node.Name]
  if value == nil then
    error("require: module '" .. tostring(node.Name) .. "' is not loaded")
  end
  return value
end

local function snapshot(id)
  local d = nodes[id]
  return d.Name, d.ClassName, number(d.Position.X), number(d.Position.Y), number(d.Position.Z),
    number(d.Size.X), number(d.Size.Y), number(d.Size.Z), number(d.Color.R), number(d.Color.G), number(d.Color.B),
    number(d.Transparency), d.Anchored, d.CanCollide
end
return snapshot, workspace._id, moveProbe, fireTouched, probeIdOf, tick, joinPlayer, guiSnapshot
`;

/** Wraps a Lua function so it can be awaited like the other host calls. */
function asAsync(value: unknown): (...args: unknown[]) => Promise<unknown[]> {
  const fn = value as { call: (...args: unknown[]) => unknown[] };
  return async (...args: unknown[]) => fn.call(...args);
}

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

  const lua = await Lua.create({ sandbox: false });
  lua.globals.set(
    "hostCreate",
    lua.createFunction((id, className) =>
      hostCreate(Number(id), String(className)),
    ),
  );
  lua.globals.set(
    "hostSetParent",
    lua.createFunction((id, parentId) =>
      hostSetParent(
        Number(id),
        parentId === null || parentId === undefined ? null : Number(parentId),
      ),
    ),
  );
  lua.globals.set(
    "hostDestroy",
    lua.createFunction((id) => hostDestroy(Number(id))),
  );
  lua.globals.set(
    "hostNow",
    lua.createFunction(() => performance.now() / 1000),
  );
  lua.globals.set(
    "hostWait",
    lua.createFunction(async (seconds) => {
      await new Promise<void>((resolve) =>
        setTimeout(resolve, Math.max(0, Number(seconds)) * 1000),
      );
    }),
  );
  // The prelude returns the host-facing helpers in a fixed order; the workspace
  // id is a plain number, the rest are Lua functions.
  const prelude = lua.execute(PRELUDE) as unknown[];
  const [
    snapshotFn,
    workspaceId,
    moveProbeFn,
    fireTouchedFn,
    probeIdFn,
    tickFn,
    joinFn,
    guiSnapshotFn,
  ] = prelude.map((value, index) => (index === 1 ? value : asAsync(value))) as [
    unknown,
    number,
    unknown,
    unknown,
    unknown,
    unknown,
    unknown,
    unknown,
  ];
  const moveProbe = moveProbeFn as (
    x: number,
    y: number,
    z: number,
  ) => Promise<void>;
  const fireTouched = fireTouchedFn as (
    partId: number,
    otherId: number,
  ) => Promise<void>;
  const joinPlayer = joinFn as (name: string) => Promise<void>;
  const tick = tickFn as () => Promise<unknown[]>;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let schedulerError: unknown;

  // Resumes due coroutines, then sleeps until the next wake time.
  const schedule = async (): Promise<void> => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    // Luau calls return a result list; the wake time is its first value.
    const [next] = await tick();
    if (typeof next === "number") {
      const delayMs = Math.max(0, (next - performance.now() / 1000) * 1000);
      timer = setTimeout(() => {
        timer = undefined;
        schedule().catch((error: unknown) => {
          schedulerError = error;
        });
      }, delayMs);
    }
  };
  const currentProbeId = async (): Promise<number> => {
    const [id] = await (probeIdFn as () => Promise<unknown[]>)();
    if (typeof id !== "number") {
      throw new Error("moveCharacter: join a player first");
    }
    return id;
  };
  const guiSnapshot = guiSnapshotFn as (id: number) => Promise<unknown[]>;
  const isUnderScreenGui = (entry: TreeEntry): boolean => {
    let current: TreeEntry | undefined = entry;
    while (current) {
      if (current.className === "ScreenGui") return true;
      current =
        current.parentId === null ? undefined : tree.get(current.parentId);
    }
    return false;
  };
  const guiElements = async (): Promise<GuiElement[]> => {
    const out: GuiElement[] = [];
    for (const entry of live()) {
      if (!isUnderScreenGui(entry)) continue;
      const [
        text,
        tr,
        tg,
        tb,
        textSize,
        font,
        xAlign,
        yAlign,
        br,
        bg,
        bb,
        bt,
        visible,
        sxs,
        sxo,
        sys,
        syo,
        pxs,
        pxo,
        pys,
        pyo,
      ] = await guiSnapshot(entry.id);
      out.push({
        id: entry.id,
        className: entry.className,
        parentId: entry.parentId,
        text: String(text),
        textColor: { r: Number(tr), g: Number(tg), b: Number(tb) },
        textSize: Number(textSize),
        font: String(font),
        textXAlignment: String(xAlign),
        textYAlignment: String(yAlign),
        background: { r: Number(br), g: Number(bg), b: Number(bb) },
        backgroundTransparency: Number(bt),
        visible: Boolean(visible),
        size: {
          xScale: Number(sxs),
          xOffset: Number(sxo),
          yScale: Number(sys),
          yOffset: Number(syo),
        },
        position: {
          xScale: Number(pxs),
          xOffset: Number(pxo),
          yScale: Number(pys),
          yOffset: Number(pyo),
        },
      });
    }
    return out;
  };
  const touching = new Set<number>();
  const snapshot = snapshotFn as (id: number) => Promise<unknown[]>;

  const view = async (entry: TreeEntry): Promise<NodeView> => {
    const [
      name,
      ,
      px,
      py,
      pz,
      sx,
      sy,
      sz,
      r,
      g,
      b,
      transparency,
      anchored,
      canCollide,
    ] = await snapshot(entry.id);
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
      canCollide: canCollide !== false && canCollide !== null,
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
    run: async (source) => {
      const result = await lua.executeAsync(source);
      await schedule();
      if (schedulerError !== undefined) throw schedulerError;
      return Array.isArray(result) ? result : [result];
    },
    moveCharacter: async (x, y, z) => {
      await moveProbe(x, y, z);
      const probeId = await currentProbeId();
      const [px, py, pz, sx, sy, sz] = (await snapshot(probeId))
        .slice(2, 8)
        .map(Number);
      const overlapping = new Set<number>();
      for (const entry of underWorkspace()) {
        if (!isPart({ className: entry.className })) continue;
        if (entry.id === probeId) continue;
        const [, , ox, oy, oz, osx, osy, osz] = await snapshot(entry.id);
        // Resting against a part counts as touching it, as in Roblox, so the
        // test allows a small margin for rounding.
        const hit =
          Math.abs(Number(ox) - px) <= (Number(osx) + sx) / 2 + TOUCH_MARGIN &&
          Math.abs(Number(oy) - (py - LEG_LENGTH / 2)) <=
            (Number(osy) + sy + LEG_LENGTH) / 2 + TOUCH_MARGIN &&
          Math.abs(Number(oz) - pz) <= (Number(osz) + sz) / 2 + TOUCH_MARGIN;
        if (hit) overlapping.add(entry.id);
      }
      const entering = [...overlapping].filter((id) => !touching.has(id));
      touching.clear();
      for (const id of overlapping) touching.add(id);
      for (const id of entering) await fireTouched(id, probeId);
    },
    gui: guiElements,
    addModule: async (name, source) => {
      await lua.executeAsync(`
        local m = Instance.new("ModuleScript")
        m.Name = "${name}"
        m.Parent = game:GetService("ReplicatedStorage")
      `);
      const [value] = lua.execute(source);
      const registry = lua.globals.get("__modules") as unknown as {
        set: (k: string, v: unknown) => void;
      };
      registry.set(name, value);
    },
    join: (name) => joinPlayer(name),
    characterPosition: async () => {
      const [x, y, z] = (await snapshot(await currentProbeId()))
        .slice(2, 5)
        .map(Number);
      return { x, y, z };
    },
    destroy: () => {
      if (timer !== undefined) clearTimeout(timer);
      // The Lua state is released with the Lua object; nothing else to close.
    },
  };
}
