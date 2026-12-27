export const LOCALE_COOKIE = "poykee-language";
export type Locale = "en" | "fr";
export function normalizeLocale(value: unknown): Locale { return value === "fr" ? "fr" : "en"; }
