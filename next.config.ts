import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return [{
      source:"/mcp",
      destination:"https://trackfit-planner-qa.vercel.app/mcp",
    },{
      source:"/.well-known/openai-apps-challenge",
      destination:"https://trackfit-planner-qa.vercel.app/.well-known/openai-apps-challenge",
    }];
  },
  async redirects() {
    return [
      {
        source: "/residential",
        destination: "/services/residential-curtain-track-installation",
        permanent: true,
      },
      {
        source: "/commercial",
        destination: "/services/commercial-curtain-track-installation",
        permanent: true,
      },
      {
        source: "/customer",
        destination: "/",
        permanent: false,
      },
      {
        source: "/installer",
        destination: "/",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
