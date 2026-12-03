import type { NextConfig } from "next";

// DESKTOP=1 builds plain files for the Mac app (desktop/), which sets these headers itself.
const desktop = process.env.DESKTOP === "1";

const nextConfig: NextConfig = desktop
  ? { output: "export" }
  : {
      // Cross-origin isolation lets the in-browser splitter use several CPU threads.
      async headers() {
        return [
          {
            source: "/(.*)",
            headers: [
              { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
              { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
            ],
          },
        ];
      },
    };

export default nextConfig;
