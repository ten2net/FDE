# AGENTS.md

本文件面向首次接触本仓库的 AI 编程代理，说明仓库结构、常用命令和修改约定。仓库文档与代码注释以中文为主，新增文档也应使用中文。

## 项目概览

本仓库是面向 FDE（Forward Deployed Engineer，前线部署工程师）的中文学习、面试与行业实战知识库，主体是 Markdown 内容，不是单一后端应用。内容覆盖角色认知、交付方法论、RAG/Agent、评测与生产化、面试题、概念课程、Palantir Ontology 和行业案例。

仓库包含四类交付形态：

1. **Docsify 文档阅读站**：根目录 `index.html` 通过 CDN 加载 Docsify，直接读取 `docs/` 和 `_sidebar.md`，无需构建。
2. **FDE OPS Dashboard**：`web/` 下的 Vite + React + TypeScript 单页应用，提供首页、文档目录、知识图谱和阅读视图；这是 GitHub Pages 当前自动构建和部署的应用。
3. **FDE FieldKit 教学应用**：`web2/03-FDE-FieldKit-Web应用/` 下独立的 Vite + React 单页应用，提供行业工作台、离线 Agent 应答、模拟演练和学习进度；不接入当前 CI。
4. **内容生产工具与技能资料**：`wechat-articles/` 是公众号文章转换流水线，`skills/fde-workflow/` 是可复用的 FDE Skill 及其参考手册（项目副产品 skill 集中放在 `skills/`），二者都不是 Web 服务。

在线入口见根 `README.md`。内容贡献规范以 `CONTRIBUTING.md` 为准。

## 目录与模块划分

- `docs/00-导读/` 至 `docs/16-fde-workflow行业落地实战/`：按编号组织的学习内容；主题目录通常以 `README.md` 作为索引。
- `docs/templates/`：发现访谈、问题陈述、POC 验收、Go-Live 等可复制模板。
- `docs/assets/`、`pictures/`：文档图片和静态资源。
- `docs/superpowers/`：历史规格、计划和设计决策记录。
- `_sidebar.md`：Docsify 侧边栏，同时是 Dashboard 知识图谱和轨道统计的唯一数据源。
- `references/sources.md`：全库外部引用总表。
- `web/`：主 Dashboard，详见下文“主 Dashboard 架构”。
- `web2/01-需求问题清单/`、`web2/02-客户访谈脚本/`：军工船舶科研院所脱敏教学案例的 Markdown 与独立 HTML 交付物。
- `web2/03-FDE-FieldKit-Web应用/`：覆盖 10 个行业的独立培训应用，详见下文“FieldKit 架构”。
- `wechat-articles/scripts/`：Python 抓取、提取、DeepSeek 整理、校验和发布脚本。
- `skills/fde-workflow/SKILL.md`：Skill 入口、增强任务路由和九步工作流；`skills/fde-workflow/references/` 是按需读取的专题手册，`references/15-augmented-fde.md` 对应 FDE2.3 赋身、ADP、认证与知识治理，`skills/fde-workflow/assets/` 含交付模板。

## 环境与关键配置

- 主 Dashboard 使用 Node.js 22（与 CI 一致）、npm、Vite 8、React 19、TypeScript 7、Tailwind CSS 4 和 oxlint。
- 主 Dashboard 配置：`web/package.json`、`web/package-lock.json`、`web/vite.config.ts`、`web/tsconfig*.json`、`web/.oxlintrc.json`。
- FieldKit 使用 Vite 6、React 18 和 JavaScript；配置在其 `package.json`、`package-lock.json` 和 `vite.config.js`。
- 公众号工具使用 Python 3，README 明确安装 `markdownify` 和 `beautifulsoup4`；仓库没有 `pyproject.toml` 或锁定的 Python 依赖清单。
- 根目录没有统一的构建、测试或包管理命令；命令必须在对应子目录执行。

## 构建、开发与检查命令

### 主 Dashboard（`web/`）

```bash
cd web
npm ci                    # CI 方式安装；本地也可 npm install
npm run dev               # 启动 Vite，predev 先生成数据并复制文档
npm run build             # prebuild + tsc -b + vite build，产物为 web/dist/
npm run lint              # oxlint
npm run preview           # 预览生产构建
npm run generate          # 仅生成知识图谱与轨道统计
npm run prepare-content   # 仅复制 docs/ 和 pictures/ 到 web/public/
```

`predev` 和 `prebuild` 都等价于依次执行 `generate` 与 `prepare-content`。只修改 Markdown 或 `_sidebar.md` 后，如未重新启动开发服务器，需要手动运行相应生成命令。

GitHub Pages 路径构建：

```bash
cd web
GITHUB_PAGES=true npm run build
```

`GITHUB_PAGES=true` 会把 Vite `base` 设为 `/FDE/`，否则为 `/`。

主站现有测试是独立断言脚本，不依赖测试框架，要求 Node.js 22+ 的原生 TypeScript 类型剥离：

```bash
cd web
node --experimental-strip-types src/lib/docPath.test.ts
```

### FieldKit（`web2/03-FDE-FieldKit-Web应用/`）

```bash
cd web2/03-FDE-FieldKit-Web应用
npm install
npm run dev               # 监听 0.0.0.0:5173
npm run build             # 产物为该目录的 dist/
npm run preview           # 监听 0.0.0.0
npm run team              # 可选：本地团队协作 API，默认 127.0.0.1:4175
```

修改行业或问题模板后重新生成确定性数据集：

```bash
node scripts/gen-data.mjs
```

FieldKit 当前没有 lint 或自动化测试脚本，也没有 GitHub Actions 部署配置。

### Docsify 文档站

根 `index.html`、`_sidebar.md` 和 `docs/` 可直接由静态 HTTP 服务器提供，无 npm 构建步骤。Markdown 也可直接在编辑器或 GitHub 中预览。不要用 `file://` 判断文档站的运行时行为。

### 公众号文章流水线

完整用法见 `wechat-articles/README.md`。典型流程：

```bash
cd wechat-articles
python3 -m venv .venv
.venv/bin/pip install markdownify beautifulsoup4
WORK=/tmp/fde
.venv/bin/python scripts/fetch.py --plan ../plan.md --dir "$WORK"
.venv/bin/python scripts/extract.py --dir "$WORK"
.venv/bin/python scripts/deepseek_pass.py --dir "$WORK"
.venv/bin/python scripts/verify.py --dir "$WORK" --polished
.venv/bin/python scripts/publish_docs.py --series "$WORK" --target ../docs/<栏目> ...
```

工作区应放在 `/tmp` 等目录，不能直接在 `docs/` 上执行提取，以免未整理的抓取结果覆盖已发布文章。`deepseek_pass.py` 需要 API 配置；`verify.py` 用于检查正文字符数和图片数。

## 主 Dashboard 架构

- `web/src/main.tsx`：React 入口；`App.tsx` 导入生成的图谱与统计 JSON，并传给 `AppShell`。
- `web/src/components/AppShell.tsx`：响应式应用框架和视图切换。桌面端使用侧边导航，移动端使用顶部栏和底部导航；处理 `?doc=...`、`?tab=...` 深链及旧 hash 兼容。
- 四个主要视图：`HomeView.tsx`（学习首页）、`LibraryView.tsx`（文档目录）、`GraphView.tsx`（知识图谱）、`ArticleView.tsx`（文章阅读、目录、上下篇和阅读进度）。
- `ForceGraphPanel.tsx`：使用 `react-force-graph-2d` 绘图。
- `Mermaid.tsx`：使用 Mermaid 异步生成 SVG；`ArticleView` 通过 `react-markdown` + `remark-gfm` 渲染正文和 Mermaid 代码块。
- `web/src/stores/dashboardStore.ts`：Zustand 管理当前标签、选中文档、搜索和最近文档，并同步 URL 查询参数。
- `web/src/stores/themeStore.ts`：深浅主题、localStorage 持久化和 `?theme=` 覆盖。
- `web/src/hooks/`：响应式断点等 hooks。
- `web/src/lib/`：文档路径解析、导航和 Markdown 目录等纯函数；`docPath.test.ts` 覆盖路径解析。
- `web/src/types/`：图谱数据类型及依赖类型声明补丁。
- `web/src/index.css`：Tailwind 4 入口与全局样式。

### 主站数据生成流水线

`web/scripts/generate-graph.mjs` 解析根 `_sidebar.md` 中的 `**轨道名**` 和 `* [标题](/docs/...)` 链接，生成：

- `web/src/data/knowledge-graph.json`
- `web/src/data/track-stats.json`

每条轨道仅前 6 篇文档成为图谱节点，其余文档仍进入列表和统计。`web/scripts/prepare-content.mjs` 把根 `docs/`、`pictures/` 复制到 `web/public/`，供浏览器运行时 fetch。

**不要直接编辑 `web/public/docs/` 或 `web/public/pictures/`**：它们会被脚本删除并重建，且已被 Git 忽略。内容应修改仓库根目录对应文件。每次生成还会更新两个 JSON 的 `generatedAt`；若内容未变化，提交前应还原仅时间戳造成的差异。

### Mermaid 与渲染注意事项

- 根 Docsify 使用 Mermaid v12 CDN：`markdown.renderer.code` 只输出 `<pre class="mermaid">`，由 `hook.doneEach` 调用 `mermaid.run()`；不要在同步 renderer 中调用返回 Promise 的 `mermaid.render()`。主题切换后需清除 `data-processed` 并重绘。
- Dashboard 的 `ReactMarkdown` 组件配置和 `remarkPlugins` 应通过 `useMemo` 保持稳定引用；阅读进度使用 ref + `requestAnimationFrame` 直接更新 DOM，避免滚动重渲染导致 Mermaid SVG 反复清空和闪烁。

## FieldKit 架构

- `src/App.jsx`：单页应用的主要视图和交互，包括首页、行业工作台、Agent、演练、学习进度和检索。
- `src/ProjectView.jsx`、`src/project.js`：V0.2 实战项目工作区、项目简报导出、完整度和逐题要点反馈；使用 `#/project`，项目数据存于 localStorage。
- `src/learning.js`：V0.3 学习数据版本、旧练习记录迁移和统一备份；四维评分与复练队列仍位于 App/project 模块。
- `src/ScenarioStudio.jsx`、`src/scenario.js`：V0.4 场景编辑、案例包 schema 校验、导入导出和确定性多轮追问；使用 `#/studio`。
- `src/TeamView.jsx`、`src/teamApi.js`、`server/index.mjs`：V0.5 本地团队账号、组织、角色权限、项目评论、导师签署和审计；数据写入已忽略的 `.data/team.json`，默认仅监听本机，不是公网生产服务。
- `src/agent.js`：默认根据预置 `answerPoints` 生成结构化离线回答；配置 `VITE_AGENT_API_URL` 后尝试 POST 到远程 Agent，失败时回退本地回答。
- `src/styles.css`：完整样式和设计系统。
- `src/data/industries.json`：生成的行业、部门、岗位、问题及回答要点数据。
- `scripts/industries-config.mjs`：10 个行业的手工配置。
- `scripts/gen-data.mjs`：九阶段问题模板和确定性数据生成器。
- 使用 hash 路由（如 `#/ind/defense`、`#/practice`、`#/progress`），学习记录存于 localStorage，无默认后端依赖。

扩展行业或问题时优先修改配置/生成器再重新生成 JSON，避免只改生成产物。远程接口的请求、响应和回退约定见 `src/agent.js` 与应用 README。

## 内容贡献与代码风格

### Markdown 内容

- 默认读者有后端/全栈经验；零基础内容放独立路径。文章应包含步骤、清单、示例或决策树，避免只有概念堆砌。
- 新内容放入对应编号目录，并同步该目录 `README.md` 和根 `_sidebar.md`；新增顶级章节或学习路径还要更新根 `README.md`。
- 外部资料采用原创综述、精华精读或重点意译，禁止整篇复制。正式文档文末包含 `## 参考与来源` 表格；无外部引用时注明“本文为原创综述”。新增来源同步 `references/sources.md`。
- `docs/07-外文精读/` 新文章必须包含 `## 精华摘要`、`## 重点内容`、`## 可操作清单`、`## 参考与来源` 四段。
- 统一使用 FDE（总称）、FDSE（Palantir 等）、Applied AI Engineer（Anthropic 等）；Decomposition、RAG、Eval、Guardrails 保留英文，首次出现附中文。新术语同步 `docs/00-导读/术语表.md`。
- 内部链接使用有效的仓库相对路径；修改导航后检查 Docsify 与 Dashboard 两种消费方式。

### 前端代码

- 遵循所在子项目现有风格，不把两套前端的依赖或写法互相混入。
- 主 Dashboard 使用无分号的 TypeScript/TSX、函数组件和类型导入；TypeScript 开启 `noUnusedLocals`、`noUnusedParameters`、`noFallthroughCasesInSwitch`、`erasableSyntaxOnly`，构建会执行类型检查。
- FieldKit 是 JavaScript/JSX，现有源码使用分号；保持其单页、离线可用的结构，除非任务明确要求重构。
- 不凭空增加依赖。主站依赖锁在 `web/package-lock.json`，FieldKit 使用自己的 lockfile。

## 测试与变更验证

- 修改主 Dashboard 后至少运行 `npm run lint`、`node --experimental-strip-types src/lib/docPath.test.ts` 和 `npm run build`。涉及路由、深链、移动端、主题或 Mermaid 时，还应在浏览器验证对应交互。
- 修改 `_sidebar.md` 后运行 `npm run generate`，检查文档数量、轨道归属和图谱；修改文档或图片后运行 `npm run prepare-content`，并在阅读页验证实际 fetch 与链接。
- 修改 FieldKit 后运行其 `npm run build`；涉及行业数据时重新生成 `industries.json`，并检查筛选、hash 深链、Agent 本地回退和 localStorage 行为。
- 修改公众号脚本后，用临时工作区跑对应阶段及 `verify.py`，不要用真实发布目录做试验。
- 当前没有全仓库测试套件，CI 只执行主 Dashboard 构建，不自动运行 lint 或断言测试。

## 部署流程

唯一现有 CI 是 `.github/workflows/pages.yml`：push 到 `main` 或手动触发后，在 Node.js 22 环境进入 `web/`，执行 `npm ci`，以 `GITHUB_PAGES=true npm run build` 构建，上传 `web/dist` 并部署到 GitHub Pages。工作流具有 `contents: read`、`pages: write` 和 `id-token: write` 权限，并启用 Pages 并发组。

FieldKit 的 `dist/` 可作为独立静态站点部署，但仓库没有为其配置自动部署。根 Docsify 站点同样可由静态托管提供；不要据此假设它由当前 Pages 工作流单独发布。

## 安全、版权与生成产物

- 不提交 `.env`、API Key、客户敏感数据、真实涉密资料或抓取工作区。`.env.example` 是唯一允许保留的 env 示例形式。
- 公众号工具的 `DEEPSEEK_API_KEY` 通过本地 `.env` 或环境变量提供；不要在源码、日志或文档中写入密钥。
- FieldKit 的 `VITE_AGENT_API_URL` 是构建时公开的浏览器变量，不是存放服务端秘密的安全位置。远程 Agent 输出必须保留人工复核定位，不能把教学指标当作已验证的现场结论。
- 行业案例均为公开脱敏教学内容；现场网络、密级、介质等未知参数使用 `[需确认]`，不要编造量化指标。
- 公众号文章和官方文档版权归原作者或发布方，保留来源；原创仓库内容采用 MIT，第三方内容同时遵循各文件和许可声明。
- 不提交 `node_modules/`、`dist/`、`build/`、Python 虚拟环境、缓存、`web/public/docs/` 或 `web/public/pictures/`。生成文件是否应提交以现有跟踪状态为准，尤其是 `web/src/data/*.json` 和 FieldKit 的 `src/data/industries.json`。
