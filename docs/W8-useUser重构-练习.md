# W8 重构：把登录态抽成 `useUser()`

> 目标：`AuthCard` 和 `MessageCard` 现在是**各写一遍**"取 session + 订阅登录变化 + 清理"。
> 抽成一个自定义 Hook，两个组件各写一行就够。
> 时间：约 40 分钟。

## 为什么值得抽

现在两个组件里都有这段（几乎一模一样）：

```tsx
useEffect(() => {
  supabase.auth.getSession().then(({ data }) => setUserEmail(...));
  const { data } = supabase.auth.onAuthStateChange((_event, session) => setUserEmail(...));
  return () => data.subscription.unsubscribe();
}, []);
```

等到第三个组件（比如"我的留言"页）也要知道当前用户，你就会抄第三遍。**复制粘贴三次之后，改动一处就会漏掉另外两处。**

## 什么是"自定义 Hook"

一个**以 `use` 开头**的函数，内部可以调用其他 Hook（`useState` / `useEffect`），并返回你想复用的东西。

它本质就是个普通函数，`use` 前缀是**约定**——让 React 和 ESLint 知道"这里面有 Hook，只能组件里调用"。

---

# 第一步：新建 `app/lib/useUser.ts`

```tsx
"use client";

import { useEffect, useState } from "react";
import { supabase } from "./supabase";

export type CurrentUser = {
  id: string;
  email: string | null;
};

export function useUser() {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const u = data.session?.user;
      setUser(u ? { id: u.id, email: u.email ?? null } : null);
      setLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const u = session?.user;
      setUser(u ? { id: u.id, email: u.email ?? null } : null);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return { user, loading };
}
```

## 三个细节，都是坑

**① `let active = true` 守卫**

`getSession()` 是异步的。如果你在它返回前就离开了页面（组件卸载），`setUser` 会作用在已经不存在的组件上——React 19 不一定报错，但这是个真实的隐患。

```tsx
if (!active) return;   // 组件没了就别设状态
```

**② `loading` 状态**

`user` 初始是 `null`，但这有两种含义：

- 还没查完（未知）
- 查完了，确实没登录

区分它们需要 `loading`。没有它，未登录的用户会看到"登录后才能留言"闪一下，即使他其实是登录状态。

**③ 只返回 `{ id, email }`**

Supabase 的 `User` 对象很大（含 token 元数据、创建时间等）。我们只需要 id 和 email，所以**重新构造一个小对象**返回——这样 Hook 的对外接口稳定，以后底层换实现也不影响调用方。

---

# 第二步：改 `AuthCard.tsx`

**删掉**：`userEmail` 的 state、整个订阅 `useEffect`。

**改成**：

```tsx
import { useUser } from "../lib/useUser";

export default function AuthCard() {
  const { user } = useUser();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  // ...signUp / signIn / signOut 不变

  if (user) {
    return (
      <div className="...">
        <p className="text-sm text-zinc-300">已登录：{user.email}</p>
        ...
```

---

# 第三步：改 `MessageCard.tsx`

**删掉**：`userEmail`、`userId` 两个 state，以及那个订阅 `useEffect`。

**改成**：

```tsx
import { useUser } from "../lib/useUser";

const { user } = useUser();
const userEmail = user?.email ?? null;     // 兼容原来的判断
const userId = user?.id ?? null;
```

**但有一处逻辑要迁移**：原来订阅里还顺手清了表单：

```tsx
    setUserEmail(session?.user.email ?? null);
    setError("");
    setText("");
```

现在换成"**用户变化时重置表单**"：

```tsx
  useEffect(() => {
    setError("");
    setText("");
    setFiles?.([]);          // ← 如果你已经改成 files 数组
  }, [user?.id]);            // 依赖：用户 id 变了才重置
```

这是 `useEffect` 依赖数组的典型用法：**不是"页面加载时"，而是"某个值变化时"**。

---

# 第四步：验收（行为必须一模一样）

| 场景 | 期望 |
|---|---|
| 未登录打开 | 「登录后才能留言」，没有输入框 |
| 登录 | 输入框出现，`已登录：xxx@xx.com` |
| 刷新页面 | 仍是登录状态（session 持久化） |
| 退出登录 | 输入框消失、提示恢复、表单清空 |
| 换另一个账号登录 | 上一个账号的草稿不残留 |

**并且**：`grep -rn "onAuthStateChange" app/` 应该只剩 `useUser.ts` 一处。

---

# 一个重要的认知：Hook ≠ 共享状态

你在 `AuthCard` 和 `MessageCard` 各调用一次 `useUser()`，**它们各自持有一份独立的 `user` state**，各自建一个订阅。

所以：

| 你得到的 | 你没得到的 |
|---|---|
| 代码复用（不用抄三遍） | 状态共享（还是两份） |
| 统一逻辑 | 单一数据源 |

登录发生时，两个组件的订阅都会触发、各自更新，**结果一致**，所以看不出问题。但订阅变成了 2 个（以后 5 个组件就是 5 个订阅）。

要真正"共享一份状态"，需要 **Context**（Provider 里调一次 `useUser`，子组件从 Context 读）。那是下一步的事——**先做 Hook，把重复代码消掉；Context 是优化，不是必需。**
