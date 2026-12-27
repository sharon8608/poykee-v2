import "server-only";
import { cookies } from "next/headers";
import { LOCALE_COOKIE, normalizeLocale } from "./locale";
import { translator } from "./messages";
export async function getLocale() { return normalizeLocale((await cookies()).get(LOCALE_COOKIE)?.value); }
export async function getT() { return translator(await getLocale()); }
