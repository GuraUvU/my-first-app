# W9：接 DeepSeek API（第一次让服务端替你说话）

> 计划表 W9 原文：「LLM API 入门：DeepSeek / 硅基流动 / OpenRouter，理解 token、system prompt、temperature」
> 产出：「后端成功调用并打印返回」
>
> 这一周的重点不是界面，是**搞懂一次模型调用发生了什么**。

## 为什么必须走服务端

| 放在前端（❌） | 放在服务端（✅） |
|---|---|
| key 打包进 JS，任何人 F12 就能抄走 | key 只在服务器内存里，浏览器永远看不到 |
| 别人用你的 key 刷你的余额 | 你还能加限流、加鉴权 |

所以路径是：

```
浏览器 → /api/chat（你的服务器）→ DeepSeek API
                ↑ key 在这里
```

`/api/chat` 就是 Next.js 的 **Route Handler**（`app/api/chat/route.ts`）。它在 Vercel 上跑在服务端，浏览器只跟你的域名打交道。

## 一个已经替你解决的技术问题

你的腾讯云站是**纯静态**的，没有服务端。加了 `/api/chat` 之后，静态导出会不会失败？

我在 `next.config.ts` 里加了一行配置解决：

```ts
pageExtensions: isStaticExport ? ["tsx", "jsx"] : ["ts", "tsx", "js", "jsx"],
```

意思：**导出静态站时，忽略 `.ts` 的路由文件**。于是：

- `npm run build`（Vercel）：包含 `ƒ /api/chat`，能调 API
- `STATIC_EXPORT=1 npm run build`（腾讯云）：跳过 API Route，导出纯静态

我验证过了，两种构建都成功。**同一份代码，两种部署，各自干各自的事。**

---

# 第一步：注册 DeepSeek，拿 API key（20 分钟）

1. 打开 <https://platform.deepseek.com/>
2. 注册 / 登录（手机号即可）
3. 左侧 **API keys** → **创建 API key** → 起个名字（比如 `my-first-app-dev`）
4. **立刻复制保存**——它只显示一次
5. 左侧 **充值**：充 **10 元**足够你练完这四周（`deepseek-chat` 大约每百万 token 几块钱）

**安全底线**（三不要）：

- 不要贴到聊天里（包括我这儿）
- 不要写进代码
- 不要提交到 GitHub

---

# 第二步：写进 `.env.local`

在 `.env.local` 里加一行（**没有 `NEXT_PUBLIC_` 前缀**）：

```env
DEEPSEEK_API_KEY=sk-你的key
```

为什么没有前缀？回顾一下：

| 前缀 | 谁能读到 | 用在哪 |
|---|---|---|
| `NEXT_PUBLIC_` | 浏览器 + 服务端 | 公开配置（Supabase URL、publishable key） |
| 无前缀 | **只有服务端** | 密钥（LLM key、数据库密码） |

已经验证过：`.env.local` 被 `.gitignore` 忽略，不会进仓库。

---

# 第三步：写 `app/api/chat/route.ts`（你来写）

我放了一个占位版（只是 echo），把它替换成真正的调用。骨架如下，**三处 TODO 你填**：

```ts
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const { message } = await req.json();

  const key = process.env.DEEPSEEK_API_KEY;
  if (!key) {
    return NextResponse.json({ error: "缺少 DEEPSEEK_API_KEY" }, { status: 500 });
  }

  // TODO 1：调用 DeepSeek
  const res = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model: "deepseek-chat",
      messages: [
        { role: "system", content: "你是一个中文助手，回答简洁，不超过三句话。" },   // TODO 2：system prompt
        { role: "user", content: message },
      ],
      temperature: 1.0,     // TODO 3：试试 0 / 1 / 1.5 的区别
    }),
  });

  if (!res.ok) {
    const detail = await res.text();
    return NextResponse.json({ error: detail }, { status: res.status });
  }

  const data = await res.json();

  return NextResponse.json({
    reply: data.choices?.[0]?.message?.content ?? "",
    usage: data.usage,
  });
}
```

## 三个 TODO 的含义

**TODO 2：system prompt（系统提示词）**

它是"给模型的角色设定"，优先级高于用户消息：

| system prompt | 效果 |
|---|---|
| `你是一个中文助手，回答简洁，不超过三句话` | 回答短、稳 |
| `你是一个毒舌但友善的评审` | 语气变犀利 |
| 不写 | 模型自由发挥，风格飘忽 |

**生产环境里 80% 的"AI 不像我要的样子"，都是 system prompt 没写对。**

**TODO 3：temperature（温度）**

控制随机性：

| 值 | 表现 | 适合 |
|---|---|---|
| `0` | 几乎每次一样，最稳定 | 分类、抽取、代码 |
| `1.0`（默认） | 平衡 | 一般对话 |
| `1.5` | 发散、有创意，也更容易胡扯 | 起名、创意文案 |

**注意**：`temperature: 0` 也不是"绝对确定"，只是采样范围收窄了。

---

# 第四步：用 curl 测试（不碰界面，先把后端跑通）

启动 dev server：

```powershell
npm run dev
```

另开一个终端：

```powershell
curl.exe -X POST http://localhost:3000/api/chat -H "Content-Type: application/json" -d '{\"message\":\"用一句话解释什么是 API\"}'
```

**预期看到**：

```json
{
  "reply": "API 是……",
  "usage": { "prompt_tokens": 32, "completion_tokens": 40, "total_tokens": 72 }
}
```

## `usage` 是这次最重要的观察

| 字段 | 含义 |
|---|---|
| `prompt_tokens` | 你发过去的字数（含 system prompt） |
| `completion_tokens` | 模型生成的字数 |
| `total_tokens` | 两个相加，**计费依据** |

**为什么值得盯**：你的 system prompt 每次都要重新发送。如果 system prompt 写了 2000 token、用户问一句话 20 token，那么**每次对话 99% 的钱花在你的 system prompt 上**。

这就是「成本控制」的起点——W12 会专门讲。

---

# 第五步：部署到 Vercel

1. Vercel → Settings → Environment Variables → 添加 `DEEPSEEK_API_KEY`
2. **类型选 `Secret`**（没有 `NEXT_PUBLIC_` 前缀，Vercel 也不会拦你）
3. 三个环境都勾
4. Deployments → Redeploy（取消 build cache）

部署完用同样的 curl 换成线上域名测一次：

```powershell
curl.exe -X POST https://my-first-app-one-sage.vercel.app/api/chat -H "Content-Type: application/json" -d '{\"message\":\"你好\"}'
```

> 注：如果你在国内没代理访问不了 vercel 域名，这一步就让手机/浏览器代劳，或者先跳过——W13 再解决国内访问。

---

# 验收

1. `curl` 能拿到 `reply` 和 `usage`
2. 断网 / key 错误时，返回的是**可读的错误信息**，不是 500 崩溃页
3. `.env.local` 没有被提交（`git status` 里看不到它）
4. 前端代码里**搜不到** `sk-` 开头的字符串（说明 key 没漏）

第 4 条用一个命令验证：

```powershell
Select-String -Path 'app\**\*.ts','app\**\*.tsx','out\**\*.js' -Pattern 'sk-[a-zA-Z0-9]{10}' -ErrorAction SilentlyContinue
```

**没有输出 = 安全。**

---

# 这一周要建立的三个认知

## 1. LLM API 就是一次 HTTP POST

没有魔法。你发一段 JSON 过去，它回一段 JSON。和 W3 调 hitokoto 是同一件事，只是：
- 请求体更大（含 system prompt 和历史消息）
- 响应更慢（1–10 秒）
- 要花钱

## 2. 模型不记得任何东西

每次请求都是**全新的对话**。它不知道你上次问了什么——除非你把历史消息一起发过去（那是 W10 的事）。

## 3. 便宜的模型 ≠ 差的选择

`deepseek-chat` 每百万 token 几块钱，已经能做你这个阶段所有练习。**先用便宜的把逻辑跑通，需要更强模型时再换**——换模型通常只需要改一个字符串。
