#!/usr/bin/env bash
# 把 AI 创作向导生成、已落入 data/scenario-packs/ 的案例包发布到线上知识库。
#
# 流程（后端不碰 git；本脚本在宿主仓库运行）：
#   1. 场景工作室用向导生成案例包 → agent 落盘到 data/scenario-packs/*.fieldkit.json
#   2. 在场景工作室试演复核，确认案例包内容可用
#   3. 运行本脚本（默认 dry-run，仅列出待发布包与需人工补全的 Markdown 骨架）
#   4. 人工补全 docs/16-fde-workflow行业落地实战/NN-行业名.md 的九步正文，更新 README 与 _sidebar.md
#   5. 确认无误后运行：bash scripts/publish-scenario-packs.sh --commit
#
# 说明：
#   - 默认 dry-run，不修改任何文件、不提交、不推送。
#   - --commit 仅对已人工补齐的 Markdown 与索引文件执行 git add/commit/push（走已配置的 SSH over 443 remote）。
#   - 不强制 push、不自动提交半成品；Markdown 九步正文必须由人工补全后再提交。

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
REPO_ROOT="$(cd "$APP_DIR/../.." && pwd)"
PACKS_DIR="$APP_DIR/data/scenario-packs"
DOCS_DIR="$REPO_ROOT/docs/16-fde-workflow行业落地实战"
SIDEBAR="$REPO_ROOT/_sidebar.md"
DO_COMMIT=0

for arg in "$@"; do
  case "$arg" in
    --commit) DO_COMMIT=1 ;;
    -h|--help) sed -n '1,22p' "$0"; exit 0 ;;
    *) echo "未知参数: $arg" >&2; exit 1 ;;
  esac
done

echo "仓库根: $REPO_ROOT"
echo "案例包目录: $PACKS_DIR"
echo "文档目录: $DOCS_DIR"

shopt -s nullglob
packs=("$PACKS_DIR"/*.fieldkit.json)
if [ ${#packs[@]} -eq 0 ]; then
  echo "未发现案例包（*.fieldkit.json）。"
  exit 0
fi

echo "发现 ${#packs[@]} 个案例包："
for pack in "${packs[@]}"; do
  name=$(python3 -c "import json,sys;print(json.load(open(sys.argv[1])).get('industry',{}).get('name',''))" "$pack" 2>/dev/null || echo '?')
  echo "  - $(basename "$pack")  [$name]"
done

echo
echo "以下为尚未在 docs/ 中入库的包（需人工补全九步 Markdown 正文）："
pending=0
for pack in "${packs[@]}"; do
  base=$(basename "$pack" .fieldkit.json)
  if ! compgen -G "$DOCS_DIR/*${base}*.md" >/dev/null && ! grep -q "$base" "$DOCS_DIR/README.md" 2>/dev/null; then
    echo "  [待发布] $(basename "$pack")"
    echo "    建议在 $DOCS_DIR 下新建 NN-${base}.md（套用 skills/fde-industry-pack/references/pack-template.md 的九步骨架），"
    echo "    并更新 $DOCS_DIR/README.md 表格与 $SIDEBAR 的 16 轨道条目。"
    pending=$((pending+1))
  fi
done

if [ "$DO_COMMIT" -eq 0 ]; then
  echo
  echo "[dry-run] 未做任何改动。复核并补全 Markdown 后，运行: bash scripts/publish-scenario-packs.sh --commit"
  exit 0
fi

echo
echo "[--commit] 检查待提交改动："
cd "$REPO_ROOT"
if [ -z "$(git status --porcelain -- "$DOCS_DIR" "$SIDEBAR" "$APP_DIR/data/scenario-packs")" ]; then
  echo "没有需要提交的改动。"
  exit 0
fi
git status --short -- "$DOCS_DIR" "$SIDEBAR" "$APP_DIR/data/scenario-packs"
echo
echo "请人工确认上述改动已补全九步正文（本脚本不会自动写 Markdown 正文）。"
read -r -p "确认提交并推送？输入 yes 继续: " ans
if [ "$ans" != "yes" ]; then echo "已取消。"; exit 0; fi

git add -- "$DOCS_DIR" "$SIDEBAR" "$APP_DIR/data/scenario-packs"
git commit -m "docs: 发布 AI 向导生成的行业案例包"
git push origin main
echo "已提交并推送。"
