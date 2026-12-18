import type { NextConfig } from "next";

const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
  : null;

const nextConfig: NextConfig = {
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
