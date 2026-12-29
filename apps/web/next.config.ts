import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Pictures our team uploads. The browser shrinks them to 3 MB first.
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
};

export default nextConfig;
