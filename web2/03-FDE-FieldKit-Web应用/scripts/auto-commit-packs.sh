#!/usr/bin/env bash
# 无人值守：检测 AI 向导落盘的案例包/工作台配置，重新生成 industries.json 并自动提交推送。
#
# 用法：由 root cron 每 2 分钟调用一次（见 README「案例包自动入库」）。
# 设计要点：
#   - flock 防并发：用 flock -n <锁文件> 包裹脚本自身（re-exec），抢不到锁即跳过；
#   - 只检测合法产物（*.fieldkit.json / *.workbench.json / industries.json），排除 README 等说明文件；
#   - push 前先跑 gen:industries，保证 Vercel 部署数据不滞后；
#   - commit 成功但 push 失败时不 reset，下次靠「补推本地领先提交」恢复；
#   - 不提交 docs/16 的 Markdown 正文（那是人工补正文流程，走 publish-scenario-packs.sh）。
set -euo pipefail

# cron 的默认 PATH 很精简（通常只有 /usr/bin:/bin），找不到 nvm 安装的 node/npm。
# 这里显式补全 PATH，保证 cron 与手动运行行为一致（npm 在 /root/n/bin）。
export PATH="/root/n/bin:$PATH"

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REPO_ROOT="$(cd "$APP_DIR/../.." && pwd)"
SCEN_DIR="$APP_DIR/data/scenario-packs"
WB_DIR="$APP_DIR/data/workbench-packs"
IND_FILE="$APP_DIR/src/data/industries.json"
LOCK=/tmp/fde-pack-git.lock
TAG="[auto-commit-packs]"

# 1) flock 防并发：外层用 flock -n 包裹一次 re-exec（--locked 标记避免递归）。
#    用 `flock -n <file> <cmd>` 而非 `exec 9>`+`flock -n 9`，前者经实测能正确竞争同一锁文件。
if [ "${1:-}" != "--locked" ]; then
  if ! flock -n "$LOCK" bash "$0" --locked "$@"; then
    # flock 返回非 0 表示抢锁失败（另实例运行中）；退出 0 避免 cron 报错告警
    echo "$TAG 另一实例持锁，本次跳过 $(date -Is)"
  fi
  exit 0
fi
shift

cd "$REPO_ROOT"

# 2) 先补推上次 push 失败残留的本地领先提交（否则 commit 后 push 失败将永远不再重试）
ahead="$(git rev-list --count origin/main..HEAD 2>/dev/null || echo 0)"
if [ "$ahead" -gt 0 ]; then
  if git push origin main; then
    echo "$TAG 补推了 $ahead 个先前未推送的提交 $(date -Is)"
  else
    echo "$TAG 补推失败，等待下次重试 $(date -Is)" >&2
    exit 1
  fi
fi

# 3) 只检测合法产物，显式排除 README.md 等说明文件
# core.quotePath=false：避免中文路径被引号转义成 \345\272\224... 导致 grep 匹配失败
changed="$(git -c core.quotePath=false status --porcelain -- "$SCEN_DIR" "$WB_DIR" "$IND_FILE" \
  | grep -E '\.(fieldkit|workbench)\.json"?$|industries\.json"?$' || true)"
if [ -z "$changed" ]; then
  echo "$TAG 无新产物 $(date -Is)"
  exit 0
fi
count="$(printf '%s\n' "$changed" | wc -l)"
echo "$TAG 检测到 $count 个变更："
printf '%s\n' "$changed"

# 4) 重新生成静态数据（gen-data.mjs 幂等：按 id 去重、源 .mjs 不改）
( cd "$APP_DIR" && npm run gen:industries >/dev/null )

# 5) 暂存三路径并提交
git add -- "$SCEN_DIR" "$WB_DIR" "$IND_FILE"
if git diff --cached --quiet; then
  echo "$TAG 暂存后无差异，跳过 commit $(date -Is)"
  exit 0
fi
msg="chore(fieldkit): 自动入库 $count 个产物 $(date -Is)"
git commit -m "$msg"
if git push origin main; then
  echo "$TAG 已提交并推送：$msg"
else
  echo "$TAG push 失败，改动保留在本地，下次 cron 重试 $(date -Is)" >&2
  exit 1
fi
