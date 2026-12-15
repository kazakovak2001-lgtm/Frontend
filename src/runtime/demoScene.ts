/**
 * A scene that uses only the supported runtime API. Shown in the Play viewport
 * until a generated game can run end to end.
 */
export const DEMO_SCENE = `
local workspace_folder = Instance.new("Folder")
workspace_folder.Name = "Demo"
workspace_folder.Parent = workspace

for i = 0, 4 do
  local platform = Instance.new("Part")
  platform.Name = "Platform" .. i
  platform.Size = Vector3.new(8, 1, 8)
  platform.Position = Vector3.new(i * 10, i * 2, 0)
  platform.Color = Color3.fromRGB(70, 110, 180)
  platform.Parent = workspace_folder
end

local crystal = Instance.new("Part")
crystal.Name = "Crystal"
crystal.Size = Vector3.new(2, 2, 2)
crystal.Position = Vector3.new(40, 10, 0)
crystal.Color = Color3.fromRGB(120, 220, 255)
crystal.Transparency = 0.2
crystal.Parent = workspace_folder

local gui = Instance.new("ScreenGui")
gui.Name = "HUD"
gui.Parent = game:GetService("Players"):GetPlayers()[1]:WaitForChild("PlayerGui")

local counter = Instance.new("TextLabel")
counter.Name = "Counter"
counter.Text = "Crystals: 0 / 10"
counter.Size = UDim2.new(0, 220, 0, 40)
counter.Position = UDim2.new(0, 20, 0, 20)
counter.TextColor3 = Color3.fromRGB(120, 220, 255)
counter.TextSize = 24
counter.Font = Enum.Font.SourceSansBold
counter.Parent = gui
`;
