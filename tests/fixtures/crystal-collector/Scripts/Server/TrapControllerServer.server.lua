--!strict
-- ModuleScript: TrapControllerServer (ReplicatedStorage > TrapControllerServer)
-- Drives the timed moving traps. Each trap group oscillates its pillars
-- up and down on a sine wave. The cycle speeds up each round
-- (difficulty scaling) up to a cap.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Players = game:GetService("Players")

local CrystalCollectorServer = require(ReplicatedStorage:WaitForChild("CrystalCollectorServer"))

local TRAP_BASE_CYCLE = 4       -- seconds for one full up/down cycle
local TRAP_MIN_CYCLE = 1.2      -- fastest allowed
local SPEEDUP_PER_ROUND = 0.25  -- subtracted each completed round
local ROUND_LIMIT = 5           -- stop speeding up after 5 rounds
local TRAP_HEIGHT_RANGE = 4     -- how far pillars move up and down

local function onTrapTouch(trapPart: BasePart)
    trapPart.Touched:Connect(function(what: BasePart)
        local character = what:FindFirstAncestorOfClass("Model")
        if character == nil then
            return
        end
        local player = Players:GetPlayerFromCharacter(character)
        if player == nil then
            return
        end

        -- The server respawns the player at their last touched checkpoint.
        CrystalCollectorServer.handleTrapDeath(player, nil)
    end)
end

local function runCycle(model: Model)
    local pillars: {BasePart} = {}
    for _, child in ipairs(model:GetChildren()) do
        if child:IsA("BasePart") and child.Name:sub(1, 4) == "Trap" then
            table.insert(pillars, child)
        end
    end

    if #pillars == 0 then
        return
    end

    -- Store base position for each pillar.
    type PillarInfo = { part: BasePart, base: Vector3 }
    local pillarInfos: {PillarInfo} = {}
    for i, part in ipairs(pillars) do
        pillarInfos[i] = { part = part, base = part.Position }
    end

    local cycle = TRAP_BASE_CYCLE
    local round = 0

    while true do
        if round < ROUND_LIMIT then
            cycle = math.max(TRAP_MIN_CYCLE, TRAP_BASE_CYCLE - round * SPEEDUP_PER_ROUND)
        end

        local half = cycle / 2
        local elapsed = 0

        while elapsed < cycle do
            task.wait(0.05)
            elapsed = elapsed + 0.05

            local phase = (elapsed / half) * math.pi
            for i, info in ipairs(pillarInfos) do
                -- Offset each pillar so they don't move in unison.
                local iPhase = phase + (i * math.pi / #pillars)
                local iOffset = math.sin(iPhase) * TRAP_HEIGHT_RANGE
                info.part.Position = Vector3.new(info.base.X, info.base.Y + iOffset, info.base.Z)
            end
        end

        round = round + 1
    end
end

local TrapController = {}

function TrapController.runForGroup(model: Model)
    task.spawn(function()
        runCycle(model)
    end)

    for _, child in ipairs(model:GetChildren()) do
        if child:IsA("BasePart") and child.Name:sub(1, 4) == "Trap" then
            onTrapTouch(child)
        end
    end
end

return TrapController
