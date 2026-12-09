import { NextResponse } from "next/server";

// 统一的 JSON 响应：保证带 charset=utf-8，中文不会乱码
function json(body: unknown, status = 200) {
  return new NextResponse(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

// 让模型"填表"的说明书（放在组件外面，只定义一次）
const SYSTEM_PROMPT = `你是一个招聘顾问。请根据简历和职位描述给出匹配度评估。

只输出 json，不要任何解释文字。格式严格如下：
{
  "score": 0-100 的整数,
  "verdict": "强烈推荐 | 值得投 | 不建议",
  "strengths": ["最多 3 条，每条不超过 20 字"],
  "gaps": ["最多 3 条"],
  "suggestions": ["最多 3 条"]
}

评分标准：
- 80 以上：核心技能高度吻合
- 60-79：基本符合，有少量缺口
- 60 以下：关键技能缺失`;

type MatchResult = {
  score: number;
  verdict: string;
  strengths: string[];
  gaps: string[];
  suggestions: string[];
};

// 校验模型输出：合法 JSON 不代表字段对
function parseMatch(raw: string): MatchResult | null {
  try {
    const obj = JSON.parse(raw);

    const score = Number(obj.score);
    if (!Number.isFinite(score) || score < 0 || score > 100) return null;

    const verdict = typeof obj.verdict === "string" ? obj.verdict.trim() : "";
    if (!verdict) return null;

    const strList = (v: unknown): string[] =>
      Array.isArray(v)
        ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "").slice(0, 5)
        : [];

    return {
      score: Math.round(score),
      verdict,
      strengths: strList(obj.strengths),
      gaps: strList(obj.gaps),
      suggestions: strList(obj.suggestions),
    };
  } catch {
    return null;
  }
}

// 调用一次模型，返回原始文本
async function callModel(key: string, resume: string, jd: string): Promise<string> {
  const res = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model: "deepseek-chat",
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: `简历：\n${resume}\n\n职位描述：\n${jd}` },
      ],
    }),
  });

  if (!res.ok) {
    const detail = await res.text();
    throw new Error("上游返回 " + res.status + "：" + detail.slice(0, 200));
  }

  const data = await res.json();
  console.log("usage:", data.usage);
  return data.choices?.[0]?.message?.content ?? "";
}

export async function POST(req: Request) {
  const key = process.env.DEEPSEEK_API_KEY;
  if (!key) {
    return json({ error: "缺少 DEEPSEEK_API_KEY" }, 500);
  }

  try {
    const { resume, jd } = await req.json();

    if (typeof resume !== "string" || typeof jd !== "string" || !resume.trim() || !jd.trim()) {
      return json({ error: "简历和职位描述都不能为空" }, 400);
    }

    // 限制长度，防止超长输入烧钱
    const resumeText = resume.slice(0, 4000);
    const jdText = jd.slice(0, 3000);

    let result: MatchResult | null = null;

    // 最多试两次：模型偶发输出不合法时自愈
    for (let attempt = 0; attempt < 2 && !result; attempt++) {
      const content = await callModel(key, resumeText, jdText);
      result = parseMatch(content);
      if (!result) {
        console.warn(`第 ${attempt + 1} 次输出不合法：`, content.slice(0, 200));
      }
    }

    if (!result) {
      return json({ error: "模型输出格式异常，请重试" }, 502);
    }

    return json(result);
  } catch (error) {
    console.error("匹配分析失败:", error);
    return json({ error: "分析失败：" + ((error as Error).message ?? "未知错误") }, 502);
  }
}
