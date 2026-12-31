import type { NextConfig } from "next";

const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
  : null;

const nextConfig: NextConfig = {
  // Exact site-wide Wix routes from the Search Console 404 export.
  // Product URLs are handled by the catalogue identity resolver; never guess.
  async redirects() {
    return [
      { source: "/about-us", destination: "/about", permanent: true },
      { source: "/painting", destination: "/products?category=paintings", permanent: true },
      { source: "/prints", destination: "/products?category=prints", permanent: true },
    ];
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "static.wixstatic.com" },
      { protocol: "https", hostname: "i.ebayimg.com" },
      { protocol: "https", hostname: "i.etsystatic.com" },
      ...(supabaseHost ? [{
        protocol: "https" as const,
        hostname: supabaseHost,
        pathname: "/storage/v1/object/public/**"
      }] : []),
    ],
  },
};

export default nextConfig;
