--!strict
-- LocalScript: PlayerController (StarterPlayerScripts > PlayerController)
-- Client-side: configures the Humanoid and provides a fallback respawn.
-- The server is authoritative on checkpoint respawn
-- (CrystalCollectorServer teleports the character after a trap kill).

local Players = game:GetService("Players")
local Player = Players.LocalPlayer

local function configureCharacter(character: Model)
    local hum = character:FindFirstChildOfClass("Humanoid")
    if hum == nil then
        return
    end

    hum.WalkSpeed = 16
    hum.JumpPower = 70
    hum.UseJumpPower = true
end

local function setup()
    local function onCharacterAdded(character: Model)
        configureCharacter(character)

        local hum = character:FindFirstChildOfClass("Humanoid")
        if hum then
            hum.Died:Connect(function()
                -- Server handles checkpoint respawn.
                -- If the character is still dead after 4 s, break joints
                -- so Roblox respawns the character normally.
                task.delay(4, function()
                    if Player.Character == character then
                        character:BreakJoints()
                    end
                end)
            end)
        end
    end

    if Player.Character then
        onCharacterAdded(Player.Character)
    end
    Player.CharacterAdded:Connect(onCharacterAdded)
end

setup()
