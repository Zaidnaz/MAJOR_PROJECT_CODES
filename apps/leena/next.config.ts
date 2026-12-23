import type { NextConfig } from "next";
import { existsSync } from "node:fs";

const config: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  async rewrites() {
    if (
      process.env.NODE_ENV === "development" ||
      !existsSync("public/jobsite/index.html")
    )
      return [];
    return {
      beforeFiles: [
        { source: "/", destination: "/jobsite/index.html" },
        {
          source: "/:page(prototypes|workspace|engineering|research|team|gallery)",
          destination: "/jobsite/:page/index.html",
        },
        { source: "/console", destination: "/" },
      ],
      afterFiles: [{ source: "/:file", destination: "/jobsite/:file" }],
      fallback: [],
    };
  },
};
export default config;
