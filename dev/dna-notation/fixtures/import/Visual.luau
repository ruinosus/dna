--!strict
-- MADE UP: Roblox's data types and numeric keys, the way a visual Config holds them
local Visual = {
	glow = Color3.fromRGB(90, 235, 225),
	offset = Vector3.new(0, 2.5, -4),
	size = UDim2.new(0.5, 0, 0, 48),
	material = Enum.Material.Neon,
	spread = NumberRange.new(1, 3),
	byLevel = { [1] = "pequeno", [5] = "medio", [10] = "grande" },
}
return Visual
