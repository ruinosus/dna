--!strict
-- MADE UP: a game's items, the way a Config module holds them (comments, a type, a cast)
export type Item = { id: string, price: number, stack: number, rarity: string, tags: { string }? }
local Itens = {
	{ id = "madeira", price = 2, stack = 50, rarity = "comum" },
	{ id = "pedra", price = 3, stack = 50, rarity = "comum", tags = { "construcao" } },
	{ id = "perola", price = 120, stack = 5, rarity = "raro", tags = { "joia", "mar" } },
} :: { Item }
return Itens
