import { getT } from "@/lib/i18n/server";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contact",
};

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<{ artwork?: string | string[]; request?: string | string[] }>;
}) {
  const t=await getT();
  const params = await searchParams;
  const artwork = typeof params.artwork === "string" ? params.artwork.slice(0, 370) : "";
  const request = typeof params.request === "string" ? params.request.slice(0, 320) : "";

  const subject = artwork
    ? t("Question about: ")+artwork
    : request ? t("Poykee artwork finder enquiry") : t("Poykee enquiry");
  const body = [artwork && t("Artwork: ") + artwork, request && t("My search: ") + request, "", t("Hello Poykee,"), "", t("Could you please confirm availability and send me more details?")].join("\n");

  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 md:py-24">
      <p className="text-sm uppercase tracking-[0.3em] text-neutral-500">
        {t("Contact")}
      </p>

      <h1 className="mt-4 text-3xl font-light sm:text-5xl">
        {t("How can we help?")}
      </h1>

      <p className="mt-8 max-w-2xl text-lg leading-8 text-neutral-600">
        {t("For questions about an artwork, condition, dimensions, shipping or additional photographs, please get in touch.")}
      </p>

      {artwork && (
        <div className="mt-8 border border-neutral-200 bg-neutral-50 p-5">
          <p className="text-xs uppercase tracking-[0.2em] text-neutral-500">
            {t("Artwork")}
          </p>
          <p className="mt-2 break-words">{artwork}</p>
        </div>
      )}

      {request && (
        <div className="mt-5 border border-neutral-200 bg-neutral-50 p-5">
          <p className="text-xs uppercase tracking-[0.2em] text-neutral-500">{t("Your search")}</p>
          <p className="mt-2 break-words">{request}</p>
        </div>
      )}

      <a
        href={`mailto:poykeeart@gmail.com?subject=${encodeURIComponent(subject)}${artwork || request ? "&body=" + encodeURIComponent(body) : ""}`}
        className="mt-10 inline-block bg-black px-8 py-4 text-sm uppercase tracking-[0.2em] text-white"
      >
        {t("Email Poykee")}
      </a>

      <div className="mt-14 border-t border-neutral-200 pt-8">
        <p className="text-sm text-neutral-500">{t("You can also find Poykee on")}</p>

        <div className="mt-4 flex flex-wrap gap-6">
          <a
            href="https://www.instagram.com/poykee_antiques/"
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            Instagram
          </a>

          <a
            href="https://www.ebay.com/str/oldmasterart"
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            eBay
          </a>

          <a
            href="https://www.etsy.com/shop/Poykee"
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            Etsy
          </a>
        </div>
      </div>
    </main>
  );
}
