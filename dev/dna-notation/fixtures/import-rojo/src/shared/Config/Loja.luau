--!strict
-- MADE UP: a Config that requires a sibling and a shared package (by the game's tree, as Rojo places them),
-- asks the engine for a service, and holds a function — the importer keeps the data and says what it left out.
local Players = game:GetService("Players")
local Precos = require("./Precos")
local Taxas = require("../../Common/Taxas")

return {
	itens = {
		{ id = "madeira", preco = Precos.madeira * Taxas.loja },
		{ id = "perola", preco = Precos.perola * Taxas.loja },
	},
	maxJogadores = 8,
	servico = Players,
	desconto = function(n: number): number
		return n * 0.9
	end,
}
