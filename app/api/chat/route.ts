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
    const { messages } = await req.json();

    if (!Array.isArray(messages) || messages.length === 0) {
      return json({ error: "messages 不能为空" }, 400);
    }

    // 只信任 user / assistant，且最多最近 12 条（防注入 + 控成本）
    const safe = messages
      .filter((m: { role?: string }) => m.role === "user" || m.role === "assistant")
      .slice(-12);

    const upstream = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: "deepseek-chat",
        stream: true,
        messages: [
          { role: "system", content: "你是一个中文助手，回答简洁。" },
          ...safe,
        ],
        temperature: 1.0,        // 0 / 1 / 1.5 
      }),
    });

    if (!upstream.ok) {
      const detail = await upstream.text();
      return json({ error: detail }, upstream.status);
    }

    return new NextResponse(upstream.body, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      }
    });
  } catch (error) {
    console.error("调用 DeepSeek 失败:", error);
    return json({ error: "调用模型失败：" + ((error as Error).message ?? "未知错误") }, 502);
  }
}