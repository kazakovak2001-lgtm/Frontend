-- Snapshot of MapBuilderServer from generated project proj-0a8eb5b0-f (Crystal Collector).
-- Used by tests/mapBuilder.test.ts to check that the runtime builds the map.
--!strict
-- ModuleScript: MapBuilderServer (ReplicatedStorage > MapBuilderServer)
-- Builds the linear crystal-cave obby procedurally: platform chain,
-- checkpoints, timed moving-trap groups and the exit zone.
-- No external assets required.

local MAP = {}

MAP.checkpointNames = { "Checkpoint1", "Checkpoint2", "Checkpoint3", "Checkpoint4" }
MAP.exitZoneName = "ExitZone"

local function createPart(parent: Instance, name: string, position: Vector3, size: Vector3, color: Color3, canCollide: boolean)
    local part = Instance.new("Part")
    part.Name = name
    part.Size = size
    part.Position = position
    part.Anchored = true
    part.CanCollide = canCollide
    part.Color = color
    part.Material = Enum.Material.SmoothPlastic
    part.Parent = parent
    return part
end

-- Platform chain. Each entry: index, x, y, z, width, height, depth.
-- Linear run along +X with 4-6 stud gaps and gentle climbs, all jumpable
-- with the default Roblox jump (JumpPower 70).
local PLATFORMS = {
    { 1,   0,  4, 0, 14, 1, 14 },   -- spawn deck
    { 2,  13,  4, 0,  6, 1,  6 },   -- small step
    { 3,  24,  5, 0,  6, 1,  6 },   -- checkpoint 1 (after trap row 1)
    { 4,  35,  6, 0,  6, 1,  6 },   -- climbing
    { 5,  46,  7, 0,  6, 1,  6 },   -- crystal hall entry
    { 6,  58,  8, 0, 10, 1,  8 },   -- hall wide ledge, checkpoint 2
    { 7,  70,  8, 0,  6, 1,  6 },   -- after trap row 2
    { 8,  81,  9, 0,  6, 1,  6 },   -- climbing
    { 9,  92,  9, 0,  6, 1,  6 },   -- checkpoint 3 (before gauntlet)
    { 10, 104, 10, 0, 6, 1,  6 },   -- gauntlet middle
    { 11, 116, 10, 0, 10, 1, 10 },  -- exit plateau, checkpoint 4
}

local function buildPlatforms()
    local group = Instance.new("Model")
    group.Name = "ObbyPlatforms"

    for _, def in ipairs(PLATFORMS) do
        local index, x, y, z, width, height, depth =
            def[1], def[2], def[3], def[4], def[5], def[6], def[7]

        local part = createPart(
            group,
            string.format("Platform%02d", index),
            Vector3.new(x, y, z),
            Vector3.new(width, height, depth),
            Color3.fromRGB(60, 80, 120),
            true
        )
        part.Transparency = 0.1

        -- Checkpoint pads sit on top of specific platforms. They are thin,
        -- non-collidable and overlap the walking height so Touched fires.
        if index == 3 or index == 6 or index == 9 or index == 11 then
            local cpIndex =
                (index == 3 and 1) or (index == 6 and 2) or (index == 9 and 3) or 4
            local pad = createPart(
                group,
                string.format("Checkpoint%02d", cpIndex),
                Vector3.new(x, y + 0.6, z),
                Vector3.new(width - 2, 0.2, depth - 2),
                Color3.fromRGB(0, 255, 200),
                false
            )
            pad.Transparency = 0.4
            pad.Material = Enum.Material.Neon
        end
    end

    group.Parent = workspace
    return group
end

local function buildTrapGroups()
    -- Three rows of moving pillars standing in the jump gaps between
    -- platforms. They oscillate up/down and cut across the jump arc.
    -- Rows have permanent 1-2 stud side lanes plus phase-offset timing,
    -- so every trap is avoidable ("tense but fair").
    local groups: {Model} = {}

    local rows = {
        -- row, x (gap centre), baseY, z offsets
        { row = 1, x = 18.5, baseY = 4, zs = { -4, 0, 4 } },      -- gap P2->P3
        { row = 2, x = 64.5, baseY = 8, zs = { -4, 0, 4 } },      -- gap P6->P7
        { row = 3, x = 98,   baseY = 10, zs = { -4.5, -1.5, 1.5, 4.5 } }, -- gap P9->P10 gauntlet
    }

    for _, def in ipairs(rows) do
        local model = Instance.new("Model")
        model.Name = string.format("TrapGroup%02d", def.row)

        local anchor = Instance.new("Part")
        anchor.Name = "Anchor"
        anchor.Anchored = true
        anchor.CanCollide = false
        anchor.Transparency = 1
        anchor.Size = Vector3.new(0.1, 0.1, 0.1)
        anchor.Position = Vector3.new(def.x, def.baseY, 0)
        anchor.Parent = model
        model.PrimaryPart = anchor

        for i, z in ipairs(def.zs) do
            local part = createPart(
                model,
                string.format("TrapPillar_%02d_%d", def.row, i),
                Vector3.new(def.x, def.baseY, z),
                Vector3.new(2, 8, 2),
                Color3.fromRGB(200, 60, 60),
                true
            )
            part.Transparency = 0.2
            part.Material = Enum.Material.Neon
        end

        model.Parent = workspace
        table.insert(groups, model)
    end

    return groups
end

local function buildExitZone()
    local model = Instance.new("Model")
    model.Name = MAP.exitZoneName

    -- Pad sits on the exit plateau (Platform11 at x=116, top y=10.5).
    local pad = createPart(
        model,
        "ExitPad",
        Vector3.new(118.5, 10.9, 0),
        Vector3.new(7, 0.5, 8),
        Color3.fromRGB(0, 255, 160),
        false
    )
    pad.Transparency = 0.3
    pad.Material = Enum.Material.Neon

    local beam = createPart(
        model,
        "ExitBeam",
        Vector3.new(118.5, 26, 0),
        Vector3.new(1, 30, 1),
        Color3.fromRGB(120, 255, 220),
        false
    )
    beam.Transparency = 0.6
    beam.Material = Enum.Material.Neon

    model.Parent = workspace
    return model
end

local function buildEnvironment()
    local group = Instance.new("Model")
    group.Name = "CaveShell"

    -- Visual cave floor only. It is deliberately NOT collidable: falling
    -- off the platform chain drops the player below y=0 where the server
    -- fall check in CrystalCollectorServer respawns them at a checkpoint.
    local floor = createPart(
        group,
        "CaveFloor",
        Vector3.new(62, -1, 0),
        Vector3.new(160, 1, 40),
        Color3.fromRGB(20, 25, 40),
        false
    )
    floor.Transparency = 0.1

    -- Decorative crystal clusters along the side walls, clear of the
    -- platform corridor (the path runs at z=-7..7).
    for i = 1, 8 do
        local side = (i % 2 == 0) and 1 or -1
        createPart(
            group,
            string.format("CrystalDeco%02d", i),
            Vector3.new(
                8 + i * 14,
                math.random(2, 14),
                side * math.random(11, 14)
            ),
            Vector3.new(0.5, math.random(4, 9), 0.5),
            Color3.fromRGB(0, 140, 220),
            false
        )
    end

    group.Parent = workspace
    return group
end

function MAP.buildTrapGroups()
    return buildTrapGroups()
end

function MAP.buildAll()
    buildPlatforms()
    local trapGroups = buildTrapGroups()
    buildExitZone()
    buildEnvironment()
    return trapGroups
end

return MAP
