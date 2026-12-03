import { NextResponse } from "next/server";

// 统一的 JSON 响应：保证带 charset=utf-8，中文不会乱码
function json(body: unknown, status = 200) {
  return new NextResponse(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

export async function POST(req: Request) {
  const key = process.env.DEEPSEEK_API_KEY;
  if (!key) {
    return json({ error: "缺少 DEEPSEEK_API_KEY" }, 500);
  }

  try {
    const { message } = await req.json();
    if (!message?.trim()) {
      return json({ error: "message 不能为空" }, 400);
    }

    const res = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: "deepseek-chat",
        messages: [
          { role: "system", content: "你是一个中文助手，回答简洁，不超过三句话。" },
          { role: "user", content: message },
        ],
        temperature: 1.0,
      }),
    });

    if (!res.ok) {
      const detail = await res.text();
      return json({ error: detail }, res.status);
    }

    const data = await res.json();
    console.log("usage:", data.usage);

    return json({
      reply: data.choices?.[0]?.message?.content ?? "",
      usage: data.usage,
    });
  } catch (error) {
    console.error("调用 DeepSeek 失败:", error);
    return json({ error: "调用模型失败：" + ((error as Error).message ?? "未知错误") }, 502);
  }
}