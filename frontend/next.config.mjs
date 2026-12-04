import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

export default function nextConfig(phase) {
  const isDev = phase === PHASE_DEVELOPMENT_SERVER;

  return {
    distDir: isDev ? ".next-dev" : ".next",

    // Transpile packages for compatibility
    transpilePackages: [
      "react-markdown",
      "remark-math",
      "remark-gfm",
      "rehype-katex",
      "rehype-highlight",
    ],

    // Compiler optimizations
    compiler: {
      removeConsole: !isDev ? {
        exclude: ["error", "warn"],
      } : false,
    },

    // The landing used to live at this path; keep old links and shares working.
    async redirects() {
      return [{ source: "/landing-prototype.html", destination: "/", permanent: true }];
    },

    // Production optimizations
    ...(!isDev && {
      compress: true,
      poweredByHeader: false,
      generateEtags: true,
    }),

  };
}