import type { NextConfig } from "next";

// 平时（Vercel 上）：服务器模式，正常构建
// 需要导出成纯静态文件（交给国内静态托管用）时：STATIC_EXPORT=1 npm run build
const isStaticExport = process.env.STATIC_EXPORT === "1";

const nextConfig: NextConfig = {
  ...(isStaticExport
    ? {
        output: "export",
        images: { unoptimized: true },
        // 导出成静态站时，把 /about 生成成 about/index.html，
        // 这样腾讯云这类静态托管不用额外配路由也能访问
        trailingSlash: true,
      }
    : {}),
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: !isStaticExport,
  partialPrefetching: !isStaticExport,
  // 静态导出时忽略 .ts 路由文件（API Route 是服务端代码，导出成静态站时不存在）
  // 这样同一份代码既能在 Vercel 跑 API，又能导出纯静态包给腾讯云
  pageExtensions: isStaticExport ? ["tsx", "jsx"] : ["ts", "tsx", "js", "jsx"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
