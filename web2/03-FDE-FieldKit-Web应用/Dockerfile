# FieldKit Agent API（方案 A：独立 Node 后端运行 CodeBuddy Agent SDK）
# 构建：docker build -t fieldkit-agent-api:local .
# 运行：见 docker-compose.yml / README.md「部署」章节。
FROM node:22-bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive \
    NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4175 \
    CODEBUDDY_INTERNET_ENVIRONMENT=internal \
    CODEBUDDY_CODE_PATH=/usr/local/bin/codebuddy

# 最小系统依赖 + Python 工具链（为后续隔离分析工具预留，当前不装重依赖）
RUN apt-get update -qq \
 && apt-get install -y -qq --no-install-recommends ca-certificates python3 python3-pip git \
 && rm -rf /var/lib/apt/lists/*

# 固定版本的 CodeBuddy CLI（SDK 依赖的可执行文件）
RUN npm install -g --registry=https://registry.npmjs.org/ @tencent-ai/codebuddy-code@2.191.1 \
 && ln -sf "$(npm root -g)/@tencent-ai/codebuddy-code/bin/codebuddy" /usr/local/bin/codebuddy \
 && chmod +x /usr/local/bin/codebuddy \
 # SDK 以 <CLI bin 的父目录>/dist/codebuddy-headless.js 定位无头入口，补软链匹配该布局
 && ln -sf "$(npm root -g)/@tencent-ai/codebuddy-code/dist" /usr/local/dist

WORKDIR /app

# 先装依赖（含锁定的 @tencent-ai/agent-sdk@0.3.313），再复制源码，利用层缓存
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --registry=https://registry.npmjs.org/

COPY server/ ./server/
COPY src/data/ ./src/data/
# 后端 server/index.mjs 复用前后端同一案例包校验模块（无 JSX，纯 ESM）
COPY --chown=node:node src/scenario-validation.mjs ./src/
# 项目副产品 skill：供容器内 CodeBuddy/agent 加载（与仓库根 skills/ 同源，改动后需同步副本）
COPY --chown=node:node skills/fde-industry-pack/ /app/.codebuddy/skills/fde-industry-pack/
COPY --chown=node:node skills/fde-workflow/ /app/.codebuddy/skills/fde-workflow/

# .data 存放任务队列、产物与团队数据；scenario-packs 为案例包自动加载目录。用卷持久化，容器中需可写
RUN mkdir -p /app/.data /app/.data/scenario-packs && chown -R node:node /app
USER node

EXPOSE 4175

# 启动前做最小自检：Node / CLI / SDK 可用（任一失败即退出，避免半启动）
RUN node -e "import('@tencent-ai/agent-sdk').then(() => console.log('agent-sdk OK'))" \
 && test -x /usr/local/bin/codebuddy

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server/index.mjs"]
