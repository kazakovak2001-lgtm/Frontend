--!strict
-- ModuleScript: CrystalCollectorServer (ReplicatedStorage > CrystalCollectorServer)
-- Core game state: crystal collection, checkpoints, timer, win/lose.
-- All rules run server-side; clients only receive state via RemoteEvents.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local CrystalCollector = {}

local TOTAL_CRYSTALS = 10
local TIMER_SECONDS = 120
local WIN_CRYSTAL_THRESHOLD = 10

type PlayerState = {
    crystals: number,
    checkpoint: string?,
    alive: boolean,
    finished: boolean,
    startTime: number,
}

local states: {[Player]: PlayerState?} = {}
local remoteEvents: {[Player]: RemoteEvent?} = {}

local function getState(player: Player): PlayerState
    local state = states[player]
    if state == nil then
        state = {
            crystals = 0,
            checkpoint = nil,
            alive = true,
            finished = false,
            startTime = os.clock(),
        }
        states[player] = state
    end
    return state
end

local function clearState(player: Player)
    states[player] = nil
end

local function sendStateUpdate(player: Player, payload: any)
    local remote = remoteEvents[player]
    if remote then
        remote:FireClient(player, payload)
    end
end

local function findPartByName(name: string): BasePart?
    -- Checkpoint pads are nested inside the ObbyPlatforms model, so a
    -- shallow workspace lookup would miss them.
    local direct = workspace:FindFirstChild(name)
    if direct and direct:IsA("BasePart") then
        return direct
    end
    return workspace:FindFirstChild(name, true)
end

local function respawnAtCheckpoint(player: Player, checkpointName: string?)
    local character = player.Character
    if character == nil then
        return
    end

    local hum = character:FindFirstChildOfClass("Humanoid")
    if hum == nil then
        return
    end

    if checkpointName then
        local cpPart = findPartByName(checkpointName)
        if cpPart then
            character:PivotTo(cpPart.CFrame * CFrame.new(0, 2, 0))
            hum.Health = hum.MaxHealth
            return
        end
    end

    -- Fallback: respawn at spawn location.
    local spawnLocation = workspace:FindFirstChild("SpawnLocation")
    if spawnLocation and spawnLocation:IsA("SpawnLocation") then
        character:PivotTo(spawnLocation.CFrame * CFrame.new(0, 3, 0))
    else
        hum.Health = hum.MaxHealth
    end
end

function CrystalCollector.handleTrapDeath(player: Player, checkpoint: string?)
    local state = getState(player)
    if state.finished then
        return
    end
    if not state.alive then
        return -- already dead, waiting for respawn
    end

    state.alive = false
    local respawnAt = checkpoint or state.checkpoint
    state.checkpoint = respawnAt

    sendStateUpdate(player, {
        eventType = "died",
        checkpoint = respawnAt,
    })

    -- Kill the character; the CharacterAdded handler teleports the new
    -- character to the stored checkpoint after Roblox respawns it.
    local character = player.Character
    if character then
        local hum = character:FindFirstChildOfClass("Humanoid")
        if hum then
            hum:Kill()
        end
    end
end

function CrystalCollector.handleCheckpointTouch(player: Player, checkpointName: string)
    local state = getState(player)
    if not state.alive or state.finished then
        return
    end
    state.checkpoint = checkpointName
end

function CrystalCollector.handleExitTouch(player: Player)
    local state = getState(player)
    if not state.alive or state.finished then
        return
    end

    if state.crystals >= WIN_CRYSTAL_THRESHOLD then
        state.finished = true
        sendStateUpdate(player, {
            eventType = "won",
            crystals = state.crystals,
            elapsed = os.clock() - state.startTime,
        })
    else
        sendStateUpdate(player, {
            eventType = "exitDenied",
            crystals = state.crystals,
            needed = WIN_CRYSTAL_THRESHOLD,
        })
    end
end

function CrystalCollector.handleCrystalCollect(player: Player)
    local state = getState(player)
    if not state.alive or state.finished then
        return
    end

    state.crystals = state.crystals + 1
    sendStateUpdate(player, {
        eventType = "collected",
        crystals = state.crystals,
    })
end

local function checkTimeout(player: Player)
    local state = states[player]
    if state == nil or state.finished or not state.alive then
        return
    end

    local elapsed = os.clock() - state.startTime
    if elapsed >= TIMER_SECONDS then
        state.alive = false
        state.finished = true
        sendStateUpdate(player, {
            eventType = "lost",
            reason = "timeout",
            crystals = state.crystals,
        })
    end
end

local function checkFallen(player: Player)
    local state = states[player]
    if state == nil or state.finished or not state.alive then
        return
    end

    local character = player.Character
    if character == nil then
        return
    end
    local root = character:FindFirstChild("HumanoidRootPart")
    if root == nil then
        return
    end

    -- Below the cave floor level: the player fell off the platform chain
    -- and is stranded (the floor is ~5 studs below the lowest deck).
    if root.Position.Y < 0 then
        CrystalCollector.handleTrapDeath(player, nil)
    end
end

function CrystalCollector.setup(options: {
    totalCrystals: number?,
    timerSeconds: number?,
    crystalSet: Model?,
    checkpointNames: {string}?,
    exitZoneName: string?,
})
    TOTAL_CRYSTALS = options.totalCrystals or TOTAL_CRYSTALS
    TIMER_SECONDS = options.timerSeconds or TIMER_SECONDS
    WIN_CRYSTAL_THRESHOLD = options.totalCrystals or WIN_CRYSTAL_THRESHOLD

    -- Fast respawn so checkpoint recovery feels immediate.
    Players.CharacterAutoRespawn = true
    Players.RespawnTime = 2

    local remoteFolder = Instance.new("Folder")
    remoteFolder.Name = "CrystalCollectorRemotes"
    remoteFolder.Parent = ReplicatedStorage

    local stateRemote = Instance.new("RemoteEvent")
    stateRemote.Name = "StateUpdate"
    stateRemote.Parent = remoteFolder

    for _, player in ipairs(Players:GetPlayers()) do
        remoteEvents[player] = stateRemote
        getState(player)
    end

    Players.PlayerAdded:Connect(function(player: Player)
        remoteEvents[player] = stateRemote
        local state = getState(player)

        player.CharacterAdded:Connect(function(character: Model)
            -- Respawn at last checkpoint instead of the default spawn.
            local hum = character:WaitForChild("Humanoid", 5)
            if hum == nil then
                return
            end
            task.wait(0.2)
            if state.checkpoint then
                respawnAtCheckpoint(player, state.checkpoint)
            end
            state.alive = true
        end)
    end)

    -- Configure existing players the same way.
    for _, player in ipairs(Players:GetPlayers()) do
        player.CharacterAdded:Connect(function(character: Model)
            local state = getState(player)
            local hum = character:WaitForChild("Humanoid", 5)
            if hum == nil then
                return
            end
            task.wait(0.2)
            if state.checkpoint then
                respawnAtCheckpoint(player, state.checkpoint)
            end
            state.alive = true
        end)
    end

    Players.PlayerRemoving:Connect(function(player: Player)
        clearState(player)
        remoteEvents[player] = nil
    end)

    -- Crystals: server-authoritative collection via Touched.
    if options.crystalSet then
        for _, crystal in ipairs(options.crystalSet:GetChildren()) do
            if crystal:IsA("Model") and crystal.PrimaryPart then
                crystal.PrimaryPart.Touched:Connect(function(what: BasePart)
                    -- Guard against duplicate queued Touched events after
                    -- the crystal has already been destroyed.
                    if crystal.Parent == nil then
                        return
                    end

                    local character = what:FindFirstAncestorOfClass("Model")
                    if character == nil then
                        return
                    end
                    local player = Players:GetPlayerFromCharacter(character)
                    if player == nil then
                        return
                    end

                    -- Don't consume the crystal while this player is dead.
                    local state = states[player]
                    if state ~= nil and (not state.alive or state.finished) then
                        return
                    end

                    crystal:Destroy()
                    CrystalCollector.handleCrystalCollect(player)
                end)
            end
        end
    end

    -- Checkpoints: server-side touch detection. The stored checkpoint is
    -- the authoritative respawn marker used by handleTrapDeath and the
    -- CharacterAdded respawn handler.
    local cpNames = options.checkpointNames or {}
    for _, cpName in ipairs(cpNames) do
        local cpPart = findPartByName(cpName)
        if cpPart then
            cpPart.Touched:Connect(function(what: BasePart)
                local character = what:FindFirstAncestorOfClass("Model")
                if character == nil then
                    return
                end
                local player = Players:GetPlayerFromCharacter(character)
                if player == nil then
                    return
                end
                CrystalCollector.handleCheckpointTouch(player, cpName)
            end)
        end
    end

    -- Exit zone.
    local exitName = options.exitZoneName or "ExitZone"
    local exitModel = workspace:FindFirstChild(exitName)
    if exitModel and exitModel:IsA("Model") then
        local pad = exitModel:FindFirstChild("ExitPad")
        if pad and pad:IsA("BasePart") then
            pad.Touched:Connect(function(what: BasePart)
                local character = what:FindFirstAncestorOfClass("Model")
                if character == nil then
                    return
                end
                local player = Players:GetPlayerFromCharacter(character)
                if player == nil then
                    return
                end
                CrystalCollector.handleExitTouch(player)
            end)
        end
    end

    -- Periodic timeout and fall checks.
    task.spawn(function()
        while true do
            for _, player in ipairs(Players:GetPlayers()) do
                checkTimeout(player)
                checkFallen(player)
            end
            task.wait(1)
        end
    end)
end

function CrystalCollector.getState(player: Player): PlayerState
    return getState(player)
end

function CrystalCollector.getTotals()
    local count = 0
    for _, state in pairs(states) do
        count = count + state.crystals
    end
    return { collected = count, total = TOTAL_CRYSTALS, timer = TIMER_SECONDS }
end

return CrystalCollector
