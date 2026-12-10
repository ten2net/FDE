# FDE 学习应用响应式重构设计（2026-12-10）

## 背景与目标

当前 `web/` 是「OPS 操作台」风格：顶部一条拥挤的工具栏、力导向图 + 指标卡片并排的仪表盘、底部跑马灯。手机端问题：

1. TopBar 在 360px 宽度下塞入 logo、LIVE、指标、搜索、主题、GitHub，不可避免换行/溢出。
2. 首页依赖 `lg:` 断点才分栏；手机端变成一长串卡片，知识图谱占首屏且在小屏上几乎不可交互。
3. 轨道（15 个）以小卡片沉在页面底部，没有持续可访问的导航。
4. 文章页 TOC 被折叠成汉堡，搜索与目录分离，阅读路径割裂。
5. 模拟实时指标（SESSIONS / 同步延迟 / 跑马灯）是「运维监控」语义，与「学习型应用」不匹配。

目标：把应用重构为**同时适配手机与 PC 的现代学习应用**——导航清晰、内容可读、搜索顺手，保留已有能力（15 轨道/284 篇文档、知识图谱、深链 `?doc=`、深浅主题）。

## 设计方向

**气质**：编辑式（editorial）学习产品——克制的强调色、清晰的排版层级、 generous 留白、微动效。不是深色运维大屏，而是「可以长时间阅读的知识库」。

**布局决策**：
- **PC（≥1024px）**：左侧固定侧边栏（轨道导航 + 搜索）+ 主内容区 + 可选右侧图谱栏（可折叠）；顶部为轻量 breadcrumb 条。
- **手机/平板（<1024px）**：顶部 56px header（标题 + 搜索图标 + 主题切换）+ 内容区 + 底部固定 4 标签导航（首页 / 目录 / 图谱 / 文章）。文章打开时自动切到「文章」标签。
- **导航状态**：新增 `activeTab: 'home' | 'library' | 'graph' | 'article'`，与 `selectedDocPath` 联动；深链打开文档时设 `activeTab='article'`。

## 信息架构

| 视图 | 手机 | PC | 说明 |
|------|------|----|------|
| Home | 首屏：学习路径入口 + 继续阅读 + 轨道卡片（2 列） | 编辑式 hero + 学习路径 + 轨道网格（3-4 列） | 取代指标卡片；保留统计但作为「知识库概览」轻量呈现 |
| Library | 轨道水平chip → 文档列表，搜索框置顶 | 左侧轨道列表 + 右侧文档列表双栏 | 统一搜索：标题/路径匹配，跨轨道 |
| Graph | 全屏图谱 + 图例 + 节点点击打开文章 | 右侧栏或全屏页 | 移动端提供「适合屏幕」按钮；节点色按主题映射 |
| Article | 全文阅读 + 吸顶进度条 + 目录抽屉（底部滑出）+ 上/下篇 | 主区阅读 + 右侧 TOC 吸顶 | Markdown 渲染、字体/行高针对长文优化 |

## 组件规划

- `AppShell.tsx`：根据 `useMediaQuery('(min-width: 1024px)')` 切换 SideNav/BottomNav，承载内容区。
- `SideNav.tsx`：PC 侧边栏，logo、搜索、轨道列表（可滚动）、底部主题/统计。
- `BottomNav.tsx`：移动底部标签，含未读徽标（当前文章）。
- `MobileHeader.tsx`：移动顶栏，标题、搜索入口、主题切换。
- `HomeView.tsx`：学习首页（hero、路径、轨道卡片、概览数字）。
- `LibraryView.tsx`：轨道/文档浏览与搜索。
- `GraphView.tsx`：封装 ForceGraphPanel，加图例和缩放控制。
- `ArticleView.tsx`：由 ArticlePanel 改造，TOC 在移动端用底部抽屉。
- 保留：`ForceGraphPanel`、`ArticlePanel` 内部逻辑、`stores/*`、`lib/*`（路径/目录工具）。

## 数据与状态

- 数据源不变：`track-stats.json`（轨道/文档）、`knowledge-graph.json`（图谱）。
- 删除 `useSimulatedRealtime` 的运维指标展示；首页只展示真实统计（15 轨道 / 284 文档 / 生成时间）。
- 持久化：阅读历史 `recentDocs` 与主题保留；新增 `activeTab` 不持久化（会话内状态）。
- 深链兼容：`?doc=...` 与旧 hash `#/docs/...` 继续支持。

## 样式系统

- CSS 变量语义化：`--surface`, `--surface-2`, `--text`, `--text-muted`, `--border`, `--brand`, `--brand-soft`；`[data-theme=dark]` 覆盖。
- 字体：标题用 `Noto Sans SC` 重字重 + 字距；正文 `Noto Sans SC`；代码 `JetBrains Mono`。
- 动效：首屏轨道卡片 stagger reveal（`motion`，200-300ms）；页面切换淡入；按钮/标签 hover 微变换；尊重 `prefers-reduced-motion`。
- 触控目标 ≥44px；底部导航加 `env(safe-area-inset-bottom)`。

## 验证方式

- `npm run lint` / `npm run build` 通过。
- `node --experimental-strip-types src/lib/docPath.test.ts` 通过。
- 用浏览器在 390×844（手机）与 1440×900（PC）两种视口检查：导航可见性、搜索、文章阅读、图谱交互、主题切换。
- 确认 `?doc=` 深链仍能打开文章。
