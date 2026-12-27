"use client";

import Link from "next/link";
import { useState } from "react";
import { TradeSelectionLink } from "./TradeSelection";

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
  const [open, setOpen] = useState(false);

  return (
    <header className="relative z-50 border-b border-neutral-200 bg-white text-neutral-950" onKeyDown={event => { if (event.key === "Escape") setOpen(false); }}>
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-3 sm:px-6 sm:py-5">
        <Link
          href="/"
          onClick={() => setOpen(false)}
          className="shrink-0 text-xl font-semibold tracking-[0.18em] sm:text-2xl sm:tracking-[0.25em]"
        >
          POYKEE
        </Link>

        <nav className="hidden items-center gap-4 text-xs uppercase tracking-[0.09em] text-neutral-600 xl:flex">
          {links.map((link) => (
            <Link
              key={link.href}
              className="transition-colors hover:text-black"
              href={link.href}
            >
              {link.label}
            </Link>
          ))}
          <TradeSelectionLink className="rounded border border-[#344d40] px-3 py-2 text-[#344d40] hover:bg-[#e6ebe4]" label="Trade" />
        </nav>

        <div className="flex items-center gap-2 xl:hidden">
          <Link href="/find" onClick={() => setOpen(false)} className="inline-flex min-h-11 items-center rounded border border-[#344d40] px-2.5 text-xs font-medium text-[#344d40]">Find art</Link>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? "Close menu" : "Open menu"}
          className="flex min-h-11 items-center gap-2 px-1 text-xs uppercase tracking-wide"
        >
          {open ? "Close" : "Menu"}

          <span className="flex w-5 flex-col gap-1">
            <span
              className={`block h-px bg-black transition-transform ${
                open ? "translate-y-[2.5px] rotate-45" : ""
              }`}
            />
            <span
              className={`block h-px bg-black transition-transform ${
                open ? "-translate-y-[2.5px] -rotate-45" : ""
              }`}
            />
          </span>
        </button>
        </div>
      </div>

      {open && (
        <div id="mobile-menu" className="absolute left-0 right-0 top-full max-h-[calc(100dvh-72px)] overflow-y-auto border-t border-neutral-100 bg-white shadow-lg xl:hidden">
          <nav className="mx-auto flex max-w-7xl flex-col px-6 py-4">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="border-b border-neutral-100 py-4 text-sm uppercase tracking-[0.16em] last:border-b-0"
              >
                {link.label}
              </Link>
            ))}
            <TradeSelectionLink label="Trade & selection" onClick={() => setOpen(false)} className="min-h-12 py-4 text-sm font-medium uppercase tracking-wide text-[#344d40]" />
          </nav>

          <div className="border-t border-neutral-100 px-6 py-5">
            <div className="mx-auto flex max-w-7xl flex-wrap gap-5 text-xs uppercase tracking-[0.15em] text-neutral-500">
              <a
                href="https://www.instagram.com/poykee_antiques/"
                target="_blank"
                rel="noopener noreferrer"
              >
                Instagram
              </a>

              <a
                href="https://www.ebay.com/str/oldmasterart"
                target="_blank"
                rel="noopener noreferrer"
              >
                eBay
              </a>

              <a
                href="https://www.etsy.com/shop/Poykee"
                target="_blank"
                rel="noopener noreferrer"
              >
                Etsy
              </a>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
