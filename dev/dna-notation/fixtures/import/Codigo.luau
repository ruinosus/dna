--!strict
-- MADE UP: a Config with code in it (a function): not plain data, so the importer says so
return {
	base = 10,
	price = function(level: number): number
		return 10 * level
	end,
}
