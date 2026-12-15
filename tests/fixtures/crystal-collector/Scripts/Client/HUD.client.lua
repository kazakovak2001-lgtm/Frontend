--!strict
-- LocalScript: HUD (StarterGui > HUD)
-- Crystal Collector – client-side HUD.
-- Displays the crystal counter and the timer on screen.
-- This is the on-screen crystal counter required by the spec.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Player = Players.LocalPlayer
local PlayerGui = Player:WaitForChild("PlayerGui")

local TOTAL_CRYSTALS = 10
local TIMER_SECONDS = 120

local function createScreenGui()
    local gui = Instance.new("ScreenGui")
    gui.Name = "CrystalCollectorHUD"
    gui.ResetOnSpawn = false
    gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
    gui.Parent = PlayerGui

    -- Crystal counter.
    local counterFrame = Instance.new("Frame")
    counterFrame.Name = "CrystalCounterFrame"
    counterFrame.Size = UDim2.new(0, 200, 0, 60)
    counterFrame.Position = UDim2.new(0, 20, 0, 20)
    counterFrame.BackgroundColor3 = Color3.fromRGB(10, 20, 40)
    counterFrame.BackgroundTransparency = 0.3
    counterFrame.BorderSizePixel = 0
    counterFrame.Parent = gui

    local counterLabel = Instance.new("TextLabel")
    counterLabel.Name = "CrystalCounter"
    counterLabel.Size = UDim2.new(1, 0, 1, 0)
    counterLabel.Position = UDim2.new(0, 0, 0, 0)
    counterLabel.BackgroundTransparency = 1
    counterLabel.Text = string.format("Crystals: 0 / %d", TOTAL_CRYSTALS)
    counterLabel.TextColor3 = Color3.fromRGB(80, 180, 255)
    counterLabel.Font = Enum.Font.SourceSansBold
    counterLabel.TextSize = 24
    counterLabel.ZIndex = 2
    counterLabel.Parent = counterFrame

    -- Timer.
    local timerLabel = Instance.new("TextLabel")
    timerLabel.Name = "TimerLabel"
    timerLabel.Size = UDim2.new(0, 200, 0, 60)
    timerLabel.Position = UDim2.new(1, -220, 0, 20)
    timerLabel.BackgroundTransparency = 1
    timerLabel.Text = string.format("Time: %ds", TIMER_SECONDS)
    timerLabel.TextColor3 = Color3.fromRGB(255, 255, 255)
    timerLabel.TextXAlignment = Enum.TextXAlignment.Right
    timerLabel.Font = Enum.Font.SourceSansBold
    timerLabel.TextSize = 24
    timerLabel.ZIndex = 2
    timerLabel.Parent = gui

    -- Status message (win/lose).
    local statusLabel = Instance.new("TextLabel")
    statusLabel.Name = "StatusLabel"
    statusLabel.Size = UDim2.new(1, -40, 0, 80)
    statusLabel.Position = UDim2.new(0, 20, 0, 100)
    statusLabel.BackgroundTransparency = 1
    statusLabel.Text = ""
    statusLabel.TextColor3 = Color3.fromRGB(255, 255, 0)
    statusLabel.Font = Enum.Font.SourceSansBold
    statusLabel.TextSize = 32
    statusLabel.TextXAlignment = Enum.TextXAlignment.Center
    statusLabel.ZIndex = 2
    statusLabel.Parent = gui

    return {
        counterLabel = counterLabel,
        timerLabel = timerLabel,
        statusLabel = statusLabel,
        gui = gui,
    }
end

local function setupHUD()
    local hud = createScreenGui()

    local startTime = os.clock()
    local runTimer = true

    -- Timer update loop.
    task.spawn(function()
        while runTimer do
            task.wait(0.1)
            local elapsed = os.clock() - startTime
            local remaining = math.max(0, math.floor(TIMER_SECONDS - elapsed))
            hud.timerLabel.Text = string.format("Time: %ds", remaining)

            if remaining <= 10 then
                hud.timerLabel.TextColor3 = Color3.fromRGB(255, 80, 80)
            end
        end
    end)

    -- State update remote.
    local remoteFolder = ReplicatedStorage:WaitForChild("CrystalCollectorRemotes")
    local stateRemote = remoteFolder:WaitForChild("StateUpdate")

    stateRemote.OnClientEvent:Connect(function(payload)
        if payload.eventType == "collected" then
            hud.counterLabel.Text = string.format("Crystals: %d / %d", payload.crystals, TOTAL_CRYSTALS)
            hud.counterLabel.TextColor3 = Color3.fromRGB(80, 255, 180)
            task.delay(1, function()
                hud.counterLabel.TextColor3 = Color3.fromRGB(80, 180, 255)
            end)
        elseif payload.eventType == "died" then
            hud.statusLabel.Text = "You fell! Respawned at last checkpoint."
            hud.statusLabel.TextColor3 = Color3.fromRGB(255, 100, 100)
            task.delay(3, function()
                hud.statusLabel.Text = ""
            end)
        elseif payload.eventType == "won" then
            runTimer = false
            hud.statusLabel.Text = "You won!"
            hud.statusLabel.TextColor3 = Color3.fromRGB(0, 255, 100)
        elseif payload.eventType == "lost" then
            runTimer = false
            hud.statusLabel.Text = "Time's up! Game over."
            hud.statusLabel.TextColor3 = Color3.fromRGB(255, 80, 80)
        elseif payload.eventType == "exitDenied" then
            hud.statusLabel.Text = string.format("You need %d more crystals to exit!", payload.needed - payload.crystals)
            hud.statusLabel.TextColor3 = Color3.fromRGB(255, 200, 0)
            task.delay(3, function()
                hud.statusLabel.Text = ""
            end)
        end
    end)
end

setupHUD()
