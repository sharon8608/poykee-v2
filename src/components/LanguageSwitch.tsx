"use client";
import { useLocale, useT } from "./LocaleProvider";
import { setLanguage } from "@/lib/i18n/actions";
export default function LanguageSwitch() {
  const locale = useLocale(), t=useT();
  return <form action={setLanguage} className="language-switch flex shrink-0 items-center" aria-label={t("Language")}>
    {(["en","fr"] as const).map(lang => <button type="submit" name="language" value={lang} key={lang} aria-pressed={locale===lang} aria-label={lang==="fr"?"Français":"English"} className={locale===lang?"active":""}>{lang.toUpperCase()}</button>)}
  </form>;
}
