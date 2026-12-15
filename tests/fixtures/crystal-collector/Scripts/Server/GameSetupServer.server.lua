--!strict
-- ServerScript: GameSetup (Workspace > GameSetup)
-- Crystal Collector – server bootstrap.
-- Builds the level, spawns crystals and wires up the game module.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Lighting = game:GetService("Lighting")

local CrystalCollectorServer = require(ReplicatedStorage:WaitForChild("CrystalCollectorServer"))
local MapBuilder = require(ReplicatedStorage:WaitForChild("MapBuilderServer"))
local TrapController = require(ReplicatedStorage:WaitForChild("TrapControllerServer"))

local TOTAL_CRYSTALS = 10
local TIMER_SECONDS = 120

local function spawnCrystal(position: Vector3, name: string)
    local model = Instance.new("Model")
    model.Name = name

    local part = Instance.new("Part")
    part.Name = "Core"
    part.Anchored = true
    part.CanCollide = true
    part.Size = Vector3.new(0.8, 0.8, 0.8)
    part.Transparency = 0.1
    part.Color = Color3.fromRGB(0, 170, 255)
    part.Shape = Enum.PartType.Ball
    part.Position = position
    part.Parent = model

    local glow = Instance.new("PointLight")
    glow.Color = Color3.fromRGB(80, 180, 255)
    glow.Brightness = 2
    glow.Range = 14
    glow.Parent = part

    local glowSurface = Instance.new("SurfaceLight")
    glowSurface.Color = Color3.fromRGB(80, 180, 255)
    glowSurface.Face = Enum.NormalId.Front
    glowSurface.Brightness = 3
    glowSurface.Range = 10
    glowSurface.Parent = part

    model.PrimaryPart = part
    model.Parent = workspace
    return model
end

local function spawnCrystalSet()
    local set = Instance.new("Model")
    set.Name = "CrystalSet"

    -- One crystal hovering above the walkable surface (top = y + 0.5) of
    -- each platform P2..P11. The spawn deck holds none, so exactly 10
    -- exist and 10 are needed to win.
    local positions = {
        Vector3.new(13, 6, 0),    -- Platform02
        Vector3.new(24, 7, 0),    -- Platform03 (checkpoint 1)
        Vector3.new(35, 8, 0),    -- Platform04
        Vector3.new(46, 9, 0),    -- Platform05
        Vector3.new(58, 10, 0),   -- Platform06 (checkpoint 2)
        Vector3.new(70, 10, 0),   -- Platform07
        Vector3.new(81, 11, 0),   -- Platform08
        Vector3.new(92, 11, 0),   -- Platform09 (checkpoint 3)
        Vector3.new(104, 12, 0),  -- Platform10
        Vector3.new(116, 12, 0),  -- Platform11 (checkpoint 4 / exit plateau)
    }

    for index, position in ipairs(positions) do
        local crystal = spawnCrystal(position, string.format("Crystal%02d", index))
        crystal.Parent = set
    end

    set.Parent = workspace
    return set
end

local function setupLighting()
    -- Dim blue cave atmosphere (spec: "dim blue light").
    Lighting.FogColor = Color3.fromRGB(10, 20, 40)
    Lighting.FogStart = 40
    Lighting.FogEnd = 250
    Lighting.ClockTime = 0.5
    Lighting.Brightness = 0.5
    Lighting.Ambient = Color3.new(0.1, 0.15, 0.25)
    Lighting.OutdoorAmbient = Color3.new(0.1, 0.15, 0.25)

    local colorCorrection = Lighting:FindFirstChildOfClass("ColorCorrectionEffect")
    if colorCorrection == nil then
        colorCorrection = Instance.new("ColorCorrectionEffect")
        colorCorrection.Name = "CaveTint"
        colorCorrection.Parent = Lighting
    end
    colorCorrection.TintColor = Color3.fromRGB(140, 170, 230)
end

local function setupGame()
    setupLighting()

    -- Build the full map: platforms, checkpoints, traps, exit zone, environment.
    local trapGroups = MapBuilder.buildAll()

    -- Start the trap oscillation loops.
    for _, group in ipairs(trapGroups) do
        TrapController.runForGroup(group)
    end

    -- Create a SpawnLocation at the spawn deck so the default
    -- respawn behaviour works when a player falls off the platforms.
    local spawnLoc = Instance.new("SpawnLocation")
    spawnLoc.Name = "SpawnLocation"
    spawnLoc.Size = Vector3.new(10, 0.5, 10)
    spawnLoc.Position = Vector3.new(0, 4.5, 0)
    spawnLoc.Anchored = true
    spawnLoc.Duration = 0
    spawnLoc.Transparency = 0.5
    spawnLoc.Color = Color3.fromRGB(100, 140, 200)
    spawnLoc.Parent = workspace

    local set = spawnCrystalSet()
    CrystalCollectorServer.setup({
        totalCrystals = TOTAL_CRYSTALS,
        timerSeconds = TIMER_SECONDS,
        crystalSet = set,
        checkpointNames = MapBuilder.checkpointNames,
        exitZoneName = MapBuilder.exitZoneName,
    })
end

setupGame()
