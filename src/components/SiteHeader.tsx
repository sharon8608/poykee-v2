"use client";
import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { TradeSelectionLink } from "./TradeSelection";
import { useT } from "./LocaleProvider";
import LanguageSwitch from "./LanguageSwitch";
const links = [
  { label: "Paintings", href: "/products?category=paintings" },
  { label: "Drawings", href: "/products?category=drawings" },
  { label: "Prints", href: "/products?category=prints" },
  { label: "Photography", href: "/products?category=photography" },
  { label: "All Works", href: "/products" },
  { label: "Find Artwork", href: "/find" },
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" },
];
export default function SiteHeader() {
  const [open,setOpen]=useState(false), t=useT();
  return <header className="relative z-50 border-b border-neutral-200 bg-white text-neutral-950" onKeyDown={e=>{if(e.key==="Escape")setOpen(false);}}>
    <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-3 sm:px-6 sm:py-4">
      <Link href="/" aria-label="Poykee" className="shrink-0" onClick={()=>setOpen(false)}><Image src="/poykee-logo.webp" width={130} height={50} alt="Poykee" priority unoptimized className="h-auto w-[100px] sm:w-[130px]" /></Link>
      <div className="flex min-w-0 items-center gap-1 sm:gap-4">
        <Link href="/account" className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 text-xs font-medium sm:text-sm" aria-label={t("My account")} onClick={()=>setOpen(false)}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="12" cy="7.5" r="3.4"/><path d="M4.5 21v-2.3a7.5 7.5 0 0 1 15 0V21"/></svg><span className="hidden sm:inline">{t("My account")}</span>
        </Link>
        <LanguageSwitch />
        <button type="button" onClick={()=>setOpen(!open)} aria-expanded={open} aria-controls="mobile-menu" aria-label={t(open?"Close menu":"Open menu")} className="flex min-h-11 w-11 items-center justify-center xl:hidden">
          <span className="flex w-5 flex-col gap-1.5"><span className={`h-px bg-black transition-transform ${open?"translate-y-[3.5px] rotate-45":""}`}/><span className={`h-px bg-black transition-transform ${open?"-translate-y-[3.5px] -rotate-45":""}`}/></span>
        </button>
      </div>
    </div>
    <nav className="mx-auto hidden max-w-7xl items-center justify-between gap-4 border-t border-neutral-100 px-6 py-3 text-[13px] font-medium xl:flex">
      {links.map(link=><Link key={link.href} className="py-2 text-neutral-600 hover:text-black hover:underline underline-offset-4" href={link.href}>{t(link.label)}</Link>)}
      <TradeSelectionLink label={t("Trade")} className="btn btn-secondary !min-h-10 !py-2"/>
    </nav>
    {open&&<nav id="mobile-menu" className="absolute left-0 right-0 top-full max-h-[calc(100dvh-72px)] overflow-y-auto border-t border-neutral-200 bg-white px-5 py-3 shadow-lg xl:hidden">
      {links.map(link=><Link key={link.href} href={link.href} onClick={()=>setOpen(false)} className="block border-b border-neutral-100 py-4 text-sm font-medium">{t(link.label)}</Link>)}
      <TradeSelectionLink label={t("Trade & selection")} onClick={()=>setOpen(false)} className="my-3 btn btn-secondary w-full"/>
    </nav>}
  </header>;
}
