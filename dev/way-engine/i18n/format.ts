// A number in the reader's own language (Intl). The platform's own app language setting is not part of the engine.
export const formatNumber = (n: number, opts?: Intl.NumberFormatOptions) => new Intl.NumberFormat(undefined, opts).format(n)
