// 把 pdfjs 的 worker / cMaps / 标准字体复制到 public/pdfjs/
// 用法：npm run prepare:pdfjs（重装依赖后需要重新跑一次）
import { cp, mkdir, access } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const src = join(root, "node_modules", "pdfjs-dist");
const dest = join(root, "public", "pdfjs");

const items = [
  ["build/pdf.worker.min.mjs", "pdf.worker.min.mjs"],
  ["cmaps", "cmaps"],
  ["standard_fonts", "standard_fonts"],
];

await mkdir(dest, { recursive: true });

for (const [from, to] of items) {
  const fromPath = join(src, from);
  try {
    await access(fromPath);
  } catch {
    console.warn("跳过（不存在）:", from);
    continue;
  }
  await cp(fromPath, join(dest, to), { recursive: true });
  console.log("已复制:", from, "→", `public/pdfjs/${to}`);
}
