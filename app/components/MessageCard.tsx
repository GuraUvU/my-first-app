"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { useUser } from "../lib/useUser";

type MessageImage = {
  id: number;
  path: string;
};

type Message = {
  id: number;
  content: string;
  created_at: string;
  user_id: string;
  images: MessageImage[];
};

export default function MessageCard() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingIndex, setUploadingIndex] = useState(-1);
  const { user } = useUser();
  const userEmail = user?.email ?? null;     // 兼容原来的判断
  const userId = user?.id ?? null;
  const canSend = !!userEmail && text.trim().length > 0 && !sending;
  const [listError, setListError] = useState("");

  useEffect(() => {
    setError("");
    setText("");
    setFiles?.([]);
  }, [user?.id]);

  async function loadMessages() {
    const { data, error } = await supabase
      .from("messages")
      .select("id, content, created_at, user_id, images(id, path)")
      .order("created_at", { ascending: false })
      .limit(10);

    if (error) {
      console.error(error);
      setListError("留言加载失败");
      return;
    }
    setListError("");
    setMessages((data as Message[]) ?? []);
  }

  async function sendMessage() {
    const content = text.trim();
    if (!content) {
      setError("先说点什么吧？");
      return;
    }

    setSending(true);
    setError("");

    try {
      const paths: string[] = [];

      if (files.length > 0) {
        const { data: userData } = await supabase.auth.getUser();
        const uid = userData.user?.id;
        if (!uid) throw new Error("用户未登录");
        for (const [i, f] of files.entries()) {
          setUploadingIndex(i);

          const ext = f.name.split(".").pop()?.toLowerCase() ?? "png";
          const path = `${uid}/${crypto.randomUUID()}.${ext}`;

          const { error: uploadError } = await supabase.storage
            .from("message-images")
            .upload(path, f, { contentType: f.type });

          if (uploadError) throw uploadError;
          paths.push(path);
        }
        setUploadingIndex(-1);
      }

      const { data: newMessage, error: msgError } = await supabase
        .from("messages")
        .insert({ content })
        .select("id")
        .single();

      if (msgError) throw msgError;

      if (paths.length > 0 && newMessage) {
        const rows = paths.map((p) => ({ message_id: newMessage.id, path: p }));

        const { error: imgError } = await supabase.from("images").insert(rows);   // ← 传数组

        if (imgError) throw imgError;
      }

      setText("");
      setFiles([]);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await loadMessages();
    } catch (err) {
      console.error(err);
      setError("发送失败：" + ((err as Error).message ?? "未知错误"));
    } finally {
      setSending(false);
    }
  }

  async function deleteMessage(m: Message) {
    if (!confirm("确定删除这条留言？图片也会一起删掉。")) return;

    setError("");
    try {
      // ① 先删文件（关键：此时手里还有 path）
      const paths = m.images.map((img) => img.path);
      if (paths.length > 0) {
        const { error: removeError } = await supabase.storage
          .from("message-images")
          .remove(paths);
        if (removeError) throw removeError;
      }

      // ② 再删数据库行（images 行会被 cascade 带走）
      const { error: delError } = await supabase
        .from("messages")
        .delete()
        .eq("id", m.id);

      if (delError) throw delError;

      await loadMessages();
    } catch (err) {
      console.error(err);
      setError("删除失败：" + ((err as Error).message ?? "未知错误"));
    }
  }

  useEffect(() => {
    loadMessages();
  }, []);

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6 sm:col-span-3">
      <h2 className="text-lg font-medium text-white text-center">留言板</h2>

      {userEmail ? (
        <>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <input
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setError("");
              }}
              maxLength={200}
              placeholder="说点什么…（最多 200 字）"
              className="flex-1 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm text-zinc-100 outline-none placeholder:text-zinc-500 focus:border-white/30"
            />
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const picked = Array.from(e.target.files ?? []);
                setFiles(picked.slice(0, 5));
              }}
              className="text-xs text-zinc-400 file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-1.5 file:text-xs file:text-zinc-200"
            />
            <button
              type="button"
              onClick={sendMessage}
              disabled={sending}
              className="rounded-xl bg-white px-6 py-2.5 text-sm font-medium text-black transition-opacity hover:opacity-80 disabled:opacity-50"
            >
              {sending ? "发送中…" : "发送"}
            </button>
          </div>
          {uploadingIndex >= 0 && (
            <p className="mt-2 text-xs text-zinc-500">
              正在上传第 {uploadingIndex + 1} / {files.length} 张…
            </p>
          )}
          {files.length > 0 && (
            <p className="mt-2 text-xs text-zinc-500">已选择 {files.length} 张图片</p>
          )}
          {error && <p className="mt-2 text-xs text-amber-400">{error}</p>}
        </>
      ) : (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <div className="flex-1 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm text-center text-zinc-400 outline-none placeholder:text-zinc-500 focus:border-white/30">
            登录后才能留言
          </div>
          <button
            type="button"
            disabled={!canSend}
            className="rounded-xl bg-white px-6 py-2.5 text-sm font-medium text-black transition-opacity hover:opacity-80 disabled:opacity-50"
          >
            不可发送
          </button>
        </div>
      )}

      <ul className="mt-5 space-y-2">
        {listError ? (
          <li className="text-center text-xs text-red-400">{listError}</li>
        ) : messages.length === 0 ? (
          <li className="text-center text-xs text-zinc-500">还没有留言，做第一个吧</li>
        ) : null}
        {messages.map((m) => (
          <li
            key={m.id}
            className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2.5 text-sm text-zinc-200"
          >
            {m.content}
            <span className="ml-2 text-[11px] text-zinc-500">
              {new Date(m.created_at).toLocaleString("zh-CN")}
            </span>
            {m.images?.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {m.images.map((img) => (
                  <img
                    key={img.id}
                    src={supabase.storage.from("message-images").getPublicUrl(img.path).data.publicUrl}
                    alt="留言配图"
                    className="h-24 w-24 rounded-lg object-cover"
                  />
                ))}
              </div>
            )}
            {m.user_id === userId && (
              <button
                type="button"
                onClick={() => deleteMessage(m)}
                className="ml-2 text-[11px] text-zinc-500 transition-colors hover:text-red-400"
              >
                删除
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}