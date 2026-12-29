import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Addresses people are likely to type.
  redirects: async () => [
    { source: "/login", destination: "/sign-in", permanent: false },
    { source: "/signup", destination: "/create-account", permanent: false },
    { source: "/sign-up", destination: "/create-account", permanent: false },
  ],
  // Pictures our team uploads. The browser shrinks them to 3 MB first.
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
};

export default nextConfig;
