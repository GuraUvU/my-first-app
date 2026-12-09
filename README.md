# 我的 AI 实验田

零基础转 AI 应用的学习项目：一个带登录、留言板和实时数据卡片的个人站点，用大肥鱼做的第一个练手项目。

## 在线地址

| 环境 | 地址 | 说明 |
|---|---|---|
| Vercel | https://my-first-app-one-sage.vercel.app | 主站，国内访问需代理 |
| 腾讯云 CloudBase | https://my-first-app-my-first-app-d0g5n3zic1ca480c4.webapps.tcloudbase.com | 国内直连，首次访问需点一次「确定访问」（测试域名提示） |

## 功能

- **个人卡片**：三张介绍卡，内容来自 Supabase 数据库，改库即改页面
- **每日一句**：调用 [hitokoto](https://hitokoto.cn/) 随机句子，可换一句（带防 CDN 缓存参数）
- **今日汇率**：open.er-api.com 的美元汇率，支持刷新
- **实时金价**：gold-api 报价 + 汇率换算成「元/克」，每 60 秒自动刷新（`Promise.all` 并行请求 + `clearInterval` 清理）
- **留言板**：登录后可发文字 + 最多 5 张图片，可删除自己的留言，图片存 Supabase Storage
- **AI 对话**：DeepSeek 流式输出（打字机）、可随时停止、支持多轮对话（仅 Vercel，静态站无服务端）
- **简历匹配工具**：上传 PDF / TXT 简历 + 粘贴 JD，返回结构化打分（分数 / 结论 / 优势 / 缺口 / 建议）。PDF 在**浏览器本地解析**，文件不上传服务器
- **登录 / 注册**：Supabase Auth（邮箱密码），登录态通过自定义 Hook `useUser()` 复用
- **关于页**：`/about`，练习 App Router 的多页面路由

界面为深色主题、移动优先，所有数据都有 **加载中（骨架屏）/ 成功 / 失败** 三种状态。

## 技术栈

| | |
|---|---|
| 框架 | Next.js 16.4（App Router / Turbopack） |
| UI | React 19 + Tailwind CSS v4 |
| 语言 | TypeScript |
| 后端 | Supabase（Postgres + Auth + Storage） |
| 部署 | Vercel（主站） + 腾讯云 CloudBase 静态托管（国内直连） |

## 本地运行

```bash
npm install          # postinstall 会自动把 pdfjs 的 worker/字体复制到 public/pdfjs
npm run dev          # http://localhost:3000
```

需要新建 `.env.local`（已被 `.gitignore` 忽略，不会提交）：

```env
NEXT_PUBLIC_SUPABASE_URL=https://<你的项目>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_<...>
```

这两个值在 Supabase 控制台的 **Project Settings → API Keys** 或项目页的 **Connect** 弹窗里。

> ⚠️ 只用 **publishable** key（公开，可暴露在前端）；`secret` / `service_role` key **绝不能**放进前端代码或提交到仓库。

## 数据结构

**表**

| 表 | 主要字段 | 权限（RLS） |
|---|---|---|
| `cards` | `title`、`lines text[]`、`sort_order` | 所有人可读 |
| `messages` | `content`、`user_id`、`created_at` | 所有人可读；仅登录用户可插入 / 删除自己的 |
| `images` | `message_id`、`path`、`user_id` | 所有人可读；仅登录用户可插入自己的（随 `messages` 级联删除） |

**Storage**

- bucket：`message-images`（公开读，2 MB 上限，仅允许 png/jpeg/webp）
- 路径约定：`{user_id}/{随机 UUID}.{ext}`
- 写入策略：登录用户只能写入**自己 user_id 目录**下的文件（`storage.foldername(name)[1] = auth.uid()`）

## 部署

**Vercel**：`git push` 后自动构建部署。

**腾讯云 CloudBase（纯静态）**：

```powershell
$env:STATIC_EXPORT='1'; npm run build; Remove-Item Env:\STATIC_EXPORT
# 产物在 out\，上传到 CloudBase 静态网站托管，部署路径为 /
```

> `STATIC_EXPORT=1` 会切到 `output: "export"` 并开启 `trailingSlash`，生成 `about/index.html` 这类静态路由。
> 注意：静态导出不支持 middleware / 服务端 API，接 LLM API（W9 起）时需要考虑换部署方式。

## 目录结构

```
app/
├── page.tsx              # 首页：数据卡片 + 组合所有区块
├── about/page.tsx        # 关于页
├── layout.tsx            # 根布局 + metadata
├── components/
│   ├── Card.tsx          # 通用卡片（props: title / lines）
│   ├── QuoteCard.tsx     # 每日一句（自带加载逻辑）
│   ├── RateCard.tsx      # 今日汇率
│   ├── GoldCard.tsx      # 实时金价（60s 轮询）
│   ├── MessageCard.tsx   # 留言板（发帖 / 多图 / 删除）
│   ├── AuthCard.tsx      # 登录注册
│   ├── Modal.tsx         # 弹窗（props: open / onClose）
│   └── Skeleton.tsx      # 骨架屏占位块
├── lib/
│   ├── supabase.ts       # 浏览器端 supabase client
│   └── useUser.ts        # 当前登录用户（自定义 Hook）
docs/                     # 学习手记与练习卡
```

## 学习手记

这个仓库同时记录了从零开始的过程：

- [`docs/踩坑日记.md`](docs/踩坑日记.md) —— 踩过的坑，按「现象 → 原因 → 做法」整理
- [`docs/W3-今日一句-练习.md`](docs/W3-今日一句-练习.md) —— 第一次调 API
- [`docs/W4-组件拆分-练习.md`](docs/W4-组件拆分-练习.md) —— 组件化与 props
- [`docs/W6-写入留言-练习.md`](docs/W6-写入留言-练习.md)、[`W6-登录与权限-练习.md`](docs/W6-登录与权限-练习.md) —— 写入与认证
- [`docs/W7-图片上传-练习.md`](docs/W7-图片上传-练习.md)、[`W7.5-多图上传-练习.md`](docs/W7.5-多图上传-练习.md) —— Storage 与多图
- [`docs/W8-删除留言-练习.md`](docs/W8-删除留言-练习.md)、[`W8-useUser重构-练习.md`](docs/W8-useUser重构-练习.md)、[`W8-骨架屏-练习.md`](docs/W8-骨架屏-练习.md) —— 重构与错误态

## 已知限制 / 下一步

- 首屏有 4 个独立的外部请求，弱网下约 3–8 秒（已有骨架屏缓解）
- 删除留言时，公开 bucket 的文件会因 CDN 缓存**最长 1 小时**仍可访问
- 上传是"先传文件、再建记录"，中途失败可能留下孤儿文件（暂无清理任务）
- 暂无编辑留言（Update）功能
- 下一步：接 LLM API（需要服务端，会改用 Vercel 部署或 Edge Function）
