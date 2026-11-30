--!strict
-- A MADE-UP game module, written by hand the way a Roblox game's Config is (comments, type casts, keys in its own
-- order), for tools/compare.mjs: the DNA's export must hold the same data, whatever the comments, casts and order.

local PescaMisticos = {
	radius = 35, -- studs
	margin = 120,
	nivelMin = 10,
	boost = 2,
	guarantee = 6, -- casts without a fantastic catch, then the next bite is one
	attribute = "PescaPontos",
	spots = {
		{
			id = "farol_azul",
			nameKey = "pontos.farol_azul",
			center = { x = 300, z = -200 },
			rule = {
				night = true,
				weathers = { "clear" },
				baits = { "isca_luz", "raw_tuna" },
			},
			pool = { "lula_azul", "baleia_noturna" },
			glow = { 120, 190, 255 },
		},
		{
			id = "toca_do_polvo",
			nameKey = "pontos.toca_do_polvo",
			center = { x = -450, z = 380 },
			rule = { weathers = { "storm" }, afterStorm = true, crafted = true },
			pool = { "polvo_gigante" },
			glow = { 240, 140, 70 },
		},
	} :: { { [string]: any } },
	refusalLevel = "pontos_nivel",
	marker = {
		buoys = 6,
		ring = 30,
		beam = { width = 2, height = 50 },
		near = 400,
		far = 550,
	},
}

return PescaMisticos
