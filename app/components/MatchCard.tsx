"use client";

import { useState } from "react";
import Skeleton from "./Skeleton";
import { extractPdfText } from "../lib/pdf";

type MatchResult = {
  score: number;
  verdict: string;
  strengths: string[];
  gaps: string[];
  suggestions: string[];
};

function friendlyError(text: string): string {
  if (/Insufficient Balance/i.test(text)) return "账户余额不足，请去 DeepSeek 充值";
  if (/rate limit/i.test(text)) return "请求太频繁，等几秒再试";
  if (/Invalid API key/i.test(text)) return "API key 无效";
  return "服务暂时不可用，请稍后再试";
}

export default function MatchCard() {
  const [resume, setResume] = useState("");
  const [jd, setJd] = useState("");
  const [result, setResult] = useState<MatchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fileName, setFileName] = useState("");
  const [parsing, setParsing] = useState(false);

  async function analyze() {
    // TODO 1：空值校验
    const doc = resume.trim();
    const position = jd.trim();
    if (!doc || !position) {
      setError("请粘贴文件或粘贴简历内容并添加职位描述");
      return;
    }
    // TODO 2：setLoading(true) / setError("") / setResult(null)
    setLoading(true);
    setError("");
    setResult(null);
    // TODO 3：fetch("/api/match", { method: "POST", body: JSON.stringify({ resume, jd }) })
    try {
      const res = await fetch("/api/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resume, jd }),
      });

      if (!res.ok) {
        const text = await res.text();
        throw new Error(friendlyError(text));
      }

      const data = await res.json();
      setResult(data as MatchResult);
    } catch (error) {
      console.error(error);
      setError((error as Error).message || "分析失败，请重试");
      // TODO 4：错误处理 + finally setLoading(false)
    } finally {
      setLoading(false);
    }
  }

  async function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;

    // 大小限制：PDF 通常更大，单独放宽
    const isPdfFile = /\.pdf$/i.test(f.name) || f.type === "application/pdf";
    const sizeLimit = isPdfFile ? 8 * 1024 * 1024 : 1024 * 1024;
    if (f.size > sizeLimit) {
      setError(`文件太大了，请控制在 ${Math.round(sizeLimit / 1024 / 1024)}MB 以内`);
      return;
    }

    // 类型校验：accept 只是提示，用户能选"所有文件"
    const isText = /\.(txt|md)$/i.test(f.name) || f.type.startsWith("text/");
    if (!isPdfFile && !isText) {
      setError("只支持 .txt / .md / .pdf 文件");
      return;
    }

    try {
      setParsing(true);
      const text = isPdfFile ? await extractPdfText(f) : await f.text();
      if (!text.trim()) {
        setError("没能从这个文件里提取到文字（可能是扫描版 PDF）");
        return;
      }
      setResume(text.slice(0, 4000));       // 和服务端的截断保持一致
      setFileName(f.name);
      setError("");
    } catch (err) {
      console.error(err);
      setError("读取文件失败，请换个文件试试");
    } finally {
      setParsing(false);
    }
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6 sm:col-span-3">
      <h2 className="text-center text-lg font-medium text-white">简历匹配度</h2>

      <div className="mt-4 space-y-2">
              <div className="flex items-center gap-2">
        <label className="cursor-pointer rounded-xl border border-white/15 px-4 py-2 text-xs text-zinc-200 transition-colors hover:bg-white/10">
          上传简历文件（PDF / TXT / MD）
          <input
            type="file"
            accept=".txt,.md,.pdf,text/plain,application/pdf"
            onChange={onPickFile}
            className="hidden"
          />
        </label>
        {fileName && (
          <span className="text-xs text-zinc-500">
            {fileName}
            {parsing ? "（解析中…）" : ""}
          </span>
        )}
      </div>
        <textarea
          value={resume}
          onChange={(e) => setResume(e.target.value)}
          placeholder="粘贴简历内容…"
          rows={4}
          className="w-full resize-y rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm text-zinc-100 outline-none placeholder:text-zinc-500 focus:border-white/30"
        />
        <textarea
          value={jd}
          onChange={(e) => setJd(e.target.value)}
          placeholder="粘贴职位描述…"
          rows={4}
          className="w-full resize-y rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm text-zinc-100 outline-none placeholder:text-zinc-500 focus:border-white/30"
        />
        <button
          type="button"
          onClick={analyze}
          disabled={loading}
          className="w-full rounded-xl bg-white px-6 py-2.5 text-sm font-medium text-black transition-opacity hover:opacity-80 disabled:opacity-50"
        >
          {loading ? "分析中…" : "开始分析"}
        </button>
      </div>

      {loading && (
        <div className="mt-5 space-y-2">
          <Skeleton className="h-6 w-24" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      )}

      {error && <p className="mt-3 text-xs text-red-400">{error}</p>}

      {result && !loading && (
        <div className="mt-5 space-y-4">
          {/* TODO 5：渲染分数 + verdict + 三个列表 */}
          {/* 分数条 */}
          <div>
            <div className="flex items-end justify-between">
              <span className="text-3xl font-semibold text-white">{result.score}</span>
              <span className="text-xs text-zinc-400">{result.verdict}</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-white"
                style={{ width: `${result.score}%` }}
              />
            </div>
          </div>

          {/* 三个列表：用一个小组件复用 */}
          {[
            { title: "优势", items: result.strengths, color: "text-emerald-300" },
            { title: "缺口", items: result.gaps, color: "text-amber-300" },
            { title: "建议", items: result.suggestions, color: "text-sky-300" },
          ].map((group) => (
            <div key={group.title}>
              <p className={`text-xs ${group.color}`}>{group.title}</p>
              <ul className="mt-1 space-y-1">
                {group.items.map((item) => (
                  <li key={item} className="text-sm leading-6 text-zinc-300">· {item}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}