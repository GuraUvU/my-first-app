// 客户端解析 PDF 为纯文本（按版面重建行）
// 依赖：pdfjs-dist + public/pdfjs/ 下的 worker 与字体（npm run prepare:pdfjs 生成）

type TextItem = {
  str: string;
  transform: number[]; // [a,b,c,d,e,f] e=x, f=y
};

// 把同一行的碎片拼起来：先按 y 分组，再按 x 排序
function layoutText(items: TextItem[]): string {
  const LINE_TOLERANCE = 4; // pt，同一行的高度容差

  const rows: { y: number; parts: { x: number; str: string }[] }[] = [];

  for (const item of items) {
    const str = item.str ?? "";
    if (!str.trim()) continue;

    const x = item.transform[4];
    const y = item.transform[5];

    // 找已有的行（y 接近）
    let row = rows.find((r) => Math.abs(r.y - y) <= LINE_TOLERANCE);
    if (!row) {
      row = { y, parts: [] };
      rows.push(row);
    }
    row.parts.push({ x, str });
  }

  // PDF 坐标系 y 轴向上：从上到下 = y 从大到小
  rows.sort((a, b) => b.y - a.y);

  return rows
    .map((row) =>
      row.parts
        .sort((a, b) => a.x - b.x)
        .map((p) => p.str)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter(Boolean)
    .join("\n");
}

export async function extractPdfText(file: File, maxPages = 10): Promise<string> {
  // 动态 import：只有用户真的上传 PDF 时才加载解析库
  const pdfjs = await import("pdfjs-dist");

  pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";

  const data = new Uint8Array(await file.arrayBuffer());

  const loadingTask = pdfjs.getDocument({
    data,
    cMapUrl: "/pdfjs/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/pdfjs/standard_fonts/",
  });

  const doc = await loadingTask.promise;

  try {
    const pages: string[] = [];
    const count = Math.min(doc.numPages, maxPages);

    for (let i = 1; i <= count; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      const text = layoutText(content.items as TextItem[]);
      if (text) pages.push(text);
    }

    return pages.join("\n\n");
  } finally {
    await loadingTask.destroy();
  }
}
