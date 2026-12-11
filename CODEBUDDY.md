# CODEBUDDY.md

This file provides guidance to CodeBuddy Code when working with code in this repository.

## 仓库性质

这是一个面向 FDE（Forward Deployed Engineer）的中文学习与面试知识库，主体是纯 Markdown 文档（根目录 `docs/`），不是传统应用。仓库里有两套前端：

- **根 `index.html` + Docsify**：文档阅读站，通过 CDN 加载 Docsify，读取 `docs/` 与 `_sidebar.md`，无需构建。
- **`web/`**：Vite + React 的 "FDE OPS Dashboard" 操作台，含文档索引与知识图谱，依赖 `docs/` 内容生成数据。

CI（`.github/workflows/pages.yml`）在 push 到 `main` 时构建 `web/` 并部署到 GitHub Pages。

## 常用命令

所有前端命令都在 `web/` 目录下执行（Node 22，与 CI 一致）：

```bash
cd web
npm install                 # 安装依赖（CI 用 npm ci）
npm run dev                 # 本地开发；predev 会先生成图谱数据并复制文档
npm run build               # 生产构建：tsc -b && vite build
npm run lint                # oxlint（配置见 web/.oxlintrc.json）
npm run preview             # 预览 dist/
npm run generate            # 仅重新生成知识图谱/统计 JSON
npm run prepare-content     # 仅重新复制 docs/ 与 pictures/ 到 public/
```

`dev` 与 `build` 的 `pre*` 钩子会自动执行 `generate` + `prepare-content`，生成产物在 `web/src/data/`。若只改了 Markdown 内容、图谱/统计没刷新，手动跑这两个脚本。

GitHub Pages 构建需要环境变量：

```bash
GITHUB_PAGES=true npm run build   # base 设为 /FDE/，产物在 web/dist/
```

`web/src/lib/docPath.test.ts` 是独立断言脚本，没有接入测试框架，用 Node 原生 TS 剥离运行（Node 22+）：

```bash
cd web
node --experimental-strip-types src/lib/docPath.test.ts
```

Markdown 文档本身无需构建，任意编辑器或 GitHub 预览即可。

## 内容架构

- `docs/00-导读` ~ `docs/14-Palantir-Ontology官方文档`：按编号组织的内容目录，编号即学习顺序/主题分组；`docs/templates/` 是可直接复制的模板；每个主题目录通常有 `README.md` 作为索引。
- `_sidebar.md`：根 Docsify 侧边栏，同时是 `web/` 图谱数据的**唯一数据源**——`web/scripts/generate-graph.mjs` 解析其中的 `**轨道名**` 标题和 `* [标题](/docs/...)` 链接，生成 `knowledge-graph.json` 与 `track-stats.json`。新增/调整文档轨道必须同步更新此文件。
- `index.html`：Docsify SPA 入口，`window.$docsify` 配置在此；主题、Mermaid、KaTeX、主题切换等脚本逻辑也在内联脚本中。Mermaid 用 v12 CDN：`markdown.renderer.code` 只输出 `<pre class="mermaid">`，由 `hook.doneEach` 调用 `mermaid.run()` 异步渲染为 SVG；不要在 renderer 里同步调用 `mermaid.render()`（v10+ 返回 Promise，会得到 `[object Promise]`）。主题切换时清除 `data-processed` 并重绘。
- `references/sources.md`：全库引用总表。
- `wechat-articles/`：把微信公众号文章转成 `docs/12-读懂FDE系列/` 与 `docs/13-读懂Ontology系列/` 离线文档的 Python 工具链（`fetch → extract → deepseek_pass → verify → publish_docs`）。成品发布到 `docs/`，工具本身留在此目录；`plan.md` 是待抓取链接清单，deepseek API key 走 `.env`（已 gitignore）。详见 `wechat-articles/README.md`。
- `docs/superpowers/`：历史 spec/plan 文档，记录视觉刷新、Dashboard 等设计决策。

## 前端架构（web/）

- `src/main.tsx` / `src/App.tsx`：入口；`App` 把生成的 graph/stats JSON 传给 `AppShell`。
- `src/components/AppShell.tsx`：响应式框架。PC（≥1024px）为左侧 `SideNav` + 主内容区；手机/平板为 `MobileHeader` + 内容区 + 固定 `BottomNav`（首页/目录/图谱/阅读）。处理 `?doc=...`、`?tab=...` 深链与旧 hash 兼容，手机端搜索为全屏浮层。
- 四个视图：`HomeView.tsx`（编辑式学习首页：hero、学习路径、轨道卡片）、`LibraryView.tsx`（手机端轨道横向 chip → 文档列表；PC 双栏）、`GraphView.tsx`（全屏图谱 + 轨道筛选）、`ArticleView.tsx`（阅读页：顶部阅读进度条、手机端底部目录抽屉、PC 端右侧 TOC、上/下篇）。文档正文由 `react-markdown` + `remark-gfm` 渲染；`ForceGraphPanel.tsx` 用 `react-force-graph-2d` 渲染知识图谱并按主题调整节点色。
- `src/stores/dashboardStore.ts`：Zustand 状态（`activeTab`、选中节点/文档、搜索、最近文档），文档路径同步到 `?doc=...`、当前标签同步到 `?tab=...`。`src/stores/themeStore.ts`：深浅主题（缺省浅色，localStorage 持久化，支持 `?theme=` 覆盖）。
- `src/hooks/useMediaQuery.ts`：响应式断点 hook。
- `src/components/Mermaid.tsx`：Mermaid v12（npm 包）封装，`mermaid.render()` 异步生成 SVG，随主题重新渲染；`ArticleView` 通过 `react-markdown` 的 `pre` 组件覆写把 `language-mermaid` 代码块替换为该组件。注意：传给 `ReactMarkdown` 的 `components` 和 `remarkPlugins` 必须 `useMemo` 稳定引用，阅读进度条也要走 ref + rAF 直接写 DOM，否则滚动触发重渲染会让 Mermaid SVG 被清空重建、出现闪烁。
- `src/lib/`：文档路径解析（`docPath.ts`，相对链接→仓库内路径）、目录提取、导航等纯函数，是测试覆盖的重点。
- `src/types/graph.ts`：图谱与统计数据类型；`react-force-graph-2d.d.ts` 为无类型依赖的声明补丁。
- 数据生成流水线：`generate-graph.mjs` 只取每条轨道前 6 篇作为图谱节点（其余仅进列表/统计）；`prepare-content.mjs` 把根目录 `docs/`、`pictures/` 复制进 `web/public/` 供运行时 fetch。这两个脚本读的是**仓库根目录**内容，不要对 `web/public/docs/` 直接编辑——它会被覆盖且已 gitignore。每次 build 都会重写 `src/data/*.json` 的 `generatedAt` 时间戳，如无内容变化可还原这两个文件。

## 内容贡献约定（来自 CONTRIBUTING.md）

- 主读者假设为有后端/全栈经验者；零基础内容放独立路径。
- 每篇应含步骤、清单、示例或决策树；外部资料写成「精华精读 + 重点意译 + 可操作清单」，禁止整篇 verbatim 搬运。
- 凡引用外部观点，文末必须有 `## 参考与来源` 表格；无引用则写「本文为原创综述」。新增引用同时更新 `references/sources.md`。
- 新建 `docs/07-外文精读/` 文章强制四段结构：`## 精华摘要`、`## 重点内容`、`## 可操作清单`、`## 参考与来源`。
- 术语统一：FDE（总称）、FDSE（Palantir 等）、Applied AI Engineer（Anthropic 等）；Decomposition、RAG、Eval、Guardrails 保留英文，首次出现附中文。新术语同步 `docs/00-导读/术语表.md`。
- 新增文档轨道时同步对应目录 `README.md`、根 `_sidebar.md`；新增顶级章节再更新根 `README.md`。
- PR 描述说明内容解决什么问题、读者如何验证。

## 工作时的注意事项

- 改了 `_sidebar.md` 或 `docs/` 内容后，前端数据需重新生成才能反映到 Dashboard（`npm run generate` / `npm run prepare-content`）。
- 根 `README.md` 是内容导航主入口，新增顶级栏目或学习路径时保持其链接有效。
- 不要提交 `.env`、抓取工作区产物或 `web/public/docs/`、`web/dist/`（均被 gitignore）。
