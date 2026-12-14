# -*- coding: utf-8 -*-
"""校验全部逐题手写话术：id 覆盖、结构完整、无重复。"""
import json, glob, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'src', 'data')
inds = json.load(open(os.path.join(DATA, 'industries.json'), encoding='utf-8'))['industries']

all_ids = {}
for ind in inds:
    for dep in ind['depts']:
        for r in dep['roles']:
            for f in r['faqs']:
                all_ids[f['id']] = ind['code']

REQUIRED = ['**B · 需复核**', '## 结论与代价', '> 代价：', '## 落地话术（可直接说）',
            '## 红线 · HITL · 兜底', '## 下一步 · Owner · 证据', '## 提醒']

tracks = {}
for path in sorted(glob.glob(os.path.join(DATA, '*-talktracks.json'))):
    d = json.load(open(path, encoding='utf-8'))
    tracks[os.path.basename(path)] = d

covered = {}
bad = []
extra = []
dup = []
for fn, d in tracks.items():
    for k, v in d.items():
        if k in covered:
            dup.append((k, covered[k], fn))
        covered[k] = fn
        miss = [s for s in REQUIRED if s not in v]
        if miss:
            bad.append((k, fn, miss))

for k in covered:
    if k not in all_ids:
        extra.append((k, covered[k]))

missing = [k for k in all_ids if k not in covered]

print('=== 话术文件 ===')
for fn, d in tracks.items():
    print(' ', fn, len(d), '条')
print('行业问题总数:', len(all_ids))
print('话术总数:', len(covered))
print('缺失问题数:', len(missing))
if missing:
    print('  示例缺失:', missing[:10])
print('多余 id 数:', len(extra))
if extra:
    print('  示例多余:', extra[:5])
print('重复 id 数:', len(dup))
if dup:
    print('  示例重复:', dup[:5])
print('结构不完整数:', len(bad))
if bad:
    print('  示例不完整:', bad[:5])

ok = not missing and not extra and not dup and not bad
print('=== 总校验:', 'PASS' if ok else 'FAIL', '===')
sys.exit(0 if ok else 1)
