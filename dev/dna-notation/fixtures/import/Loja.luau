--!strict
-- MADE UP: a shop: constants on top and the rows of what it sells
local Loja = {
	refreshSeconds = 600,
	discount = 0.15,
	open = true,
	offers = {
		{ id = "oferta_1", item = "madeira", count = 10, price = 15 },
		{ id = "oferta_2", item = "perola", count = 1, price = 100, limited = true },
	},
	ui = { columns = 3, cardHeight = 190 },
}
return Loja
