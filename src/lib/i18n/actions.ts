"use server";
import { cookies } from "next/headers";
import { LOCALE_COOKIE, normalizeLocale } from "./locale";
export async function setLanguage(formData: FormData) {
  const locale = normalizeLocale(formData.get("language"));
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: 31536000, sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" });
}
