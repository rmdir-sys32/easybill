import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  allowedDevOrigins: [
    "client.pi4labs.xyz",
    "*.pi4labs.xyz",
    ...(process.env.EASYBILL_DEV_ORIGINS || "")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
  ],
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
  async rewrites() {
    const api = process.env.EASYBILL_API_URL || "http://127.0.0.1:8000"
    return [{ source: "/api/backend/:path*", destination: `${api}/:path*` }]
  },
}

export default nextConfig
