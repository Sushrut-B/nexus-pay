/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Phase 5 — reproducible, minimal production runtime artifact.
  output: "standalone",
  transpilePackages: [
    "@nexus/api-client",
    "@nexus/database",
    "@nexus/shared-types",
    "@nexus/ui",
    "@nexus/validation",
  ],
  serverExternalPackages: ["@node-rs/argon2", "@prisma/client"],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
