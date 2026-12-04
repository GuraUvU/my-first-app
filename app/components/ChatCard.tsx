"use client";

import { useEffect, useRef, useState } from "react";
import Skeleton from "./Skeleton";

type ChatMessage = { role: "user" | "assistant"; content: string };

function friendlyError(text: string): string {
    if (/Insufficient Balance/i.test(text)) return "账户余额不足，请去 DeepSeek 充值";
    if (/rate limit/i.test(text)) return "请求太频繁，等几秒再试";
    if (/Invalid API key/i.test(text)) return "API key 无效";
    return "服务暂时不可用，请稍后再试";
}

export default function ChatCard() {
    const [question, setQuestion] = useState("");
    const [answer, setAnswer] = useState("");
    const [history, setHistory] = useState<ChatMessage[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const controllerRef = useRef<AbortController | null>(null);
    const listRef = useRef<HTMLDivElement | null>(null);
    const stickRef = useRef(true);

    async function ask() {
        const message = question.trim();
        if (!message) {
            setError("先问点什么吧");
            return;
        }

        const withUser: ChatMessage[] = [...history, { role: "user", content: message }];
        const controller = new AbortController();
        controllerRef.current = controller;
        const timer = setTimeout(() => controller.abort(), 60000);   // 60 秒兜底

        setHistory(withUser);
        setQuestion("");
        setAnswer("");
        setLoading(true);
        setError("");

        let accumulated = "";

        try {
            const res = await fetch("/api/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ messages: withUser }),
                signal: controller.signal,
            });

            if (!res.ok || !res.body) {
                const text = await res.text();
                throw new Error(friendlyError(text));     // ← 翻译后再抛
            }

            const reader = res.body.getReader();
            const decoder = new TextDecoder("utf-8");
            let buffer = "";

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split("\n");
                buffer = lines.pop() ?? "";

                for (const line of lines) {
                    const trimmed = line.trim();
                    if (!trimmed.startsWith("data:")) continue;
                    const payload = trimmed.slice(5).trim();
                    if (payload === "[DONE]") continue;

                    try {
                        const parsed = JSON.parse(payload);
                        const delta = parsed.choices?.[0]?.delta?.content;
                        if (delta) {
                            accumulated += delta;
                            setAnswer(accumulated);
                        }
                    } catch {
                        /* 半截 JSON，跳过 */
                    }
                }
            }

            if (accumulated) {
                setHistory([...withUser, { role: "assistant", content: accumulated }]);
            }
        } catch (error) {
            if ((error as Error).name === "AbortError") {
                if (accumulated) {
                    setHistory([...withUser, { role: "assistant", content: accumulated }]);
                }
            } else {
                console.error(error);
                // 先把已生成的部分存进历史，再报错
                if (accumulated) {
                    setHistory([...withUser, { role: "assistant", content: accumulated }]);
                }
                const msg = (error as Error).message ?? "";
                setError(
                    /Failed to fetch|NetworkError|load failed/i.test(msg)
                        ? "网络连接失败，请检查网络后重试"
                        : "出错了：" + (msg || "未知错误"));
            }
        } finally {
            setLoading(false);
            setAnswer("");
            controllerRef.current = null;
            clearTimeout(timer);
        }
    }

    function stop() {
        controllerRef.current?.abort();
    }

    function handleScroll() {
        const el = listRef.current;
        if (!el) return;
        stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    }

    // 内容变化时，若用户没往上翻，就自动跟到底
    useEffect(() => {
        const el = listRef.current;
        if (!el || !stickRef.current) return;
        el.scrollTop = el.scrollHeight;
    }, [history, answer]);

    return (
        <div className="flex flex-col rounded-2xl border border-white/10 bg-white/[0.04] p-6 sm:col-span-3">
            <h2 className="text-center text-lg font-medium text-white">问 AI</h2>

            {/* 对话区：固定高度 + 内部滚动 */}
            <div
                ref={listRef}
                onScroll={handleScroll}
                className="mt-4 h-72 space-y-3 overflow-y-auto pr-2"
            >
                {history.map((m, i) => (
                    <div
                        key={i}
                        className={
                            m.role === "user"
                                ? "ml-auto max-w-[85%] whitespace-pre-wrap rounded-2xl bg-white/10 px-4 py-2.5 text-sm leading-6 text-zinc-100"
                                : "mr-auto max-w-[85%] whitespace-pre-wrap rounded-2xl bg-white/[0.06] px-4 py-2.5 text-sm leading-7 text-zinc-200"
                        }
                    >
                        {m.content}
                    </div>
                ))}

                {answer && (
                    <div className="mr-auto max-w-[85%] whitespace-pre-wrap rounded-2xl bg-white/[0.06] px-4 py-2.5 text-sm leading-7 text-zinc-200">
                        {answer}
                        {loading && <span className="ml-0.5 inline-block animate-pulse">▍</span>}
                    </div>
                )}

                {loading && !answer && (
                    <div className="space-y-2">
                        <Skeleton className="h-4 w-3/4" />
                        <Skeleton className="h-4 w-1/2" />
                    </div>
                )}

                {history.length === 0 && !loading && (
                    <p className="pt-24 text-center text-xs text-zinc-500">问点什么开始吧</p>
                )}
            </div>

            {/* 输入栏：永远在最下方 */}
            <div className="mt-4 flex flex-col gap-2 border-t border-white/10 pt-4 sm:flex-row">
                <input
                    value={question}
                    onChange={(e) => {
                        setQuestion(e.target.value);
                        setError("");
                    }}
                    onKeyDown={(e) => {
                        if (e.key === "Enter" && !loading && !e.nativeEvent.isComposing) ask();
                    }}
                    placeholder="问点什么…（回车发送）"
                    className="flex-1 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm text-zinc-100 outline-none placeholder:text-zinc-500 focus:border-white/30"
                />
                {loading ? (
                    <button
                        type="button"
                        onClick={stop}
                        className="rounded-xl border border-white/15 px-6 py-2.5 text-sm text-zinc-200 transition-colors hover:bg-white/10"
                    >
                        停止
                    </button>
                ) : (
                    <button
                        type="button"
                        onClick={ask}
                        className="rounded-xl bg-white px-6 py-2.5 text-sm font-medium text-black transition-opacity hover:opacity-80"
                    >
                        提问
                    </button>
                )}
            </div>

            {error && <p className="mt-2 text-xs text-red-400">{error}</p>}
        </div>
    );
}