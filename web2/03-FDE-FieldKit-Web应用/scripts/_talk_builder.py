# -*- coding: utf-8 -*-
"""逐题手写话术构建助手（供生成脚本 import）。

用法：
    from _talk_builder import TalkBuilder
    b = TalkBuilder()
    b.add(id, verdict, cost, speech, redline, hitl, nextstep, owner, evidence,
          confirmed='', todo='')
    b.dump('src/data/xxx-talktracks.json')

严格套用 fde-workflow 现场输出合同：
    级别标注 → 结论与代价 → 已确认/待确认 → 可直接说的话术 →
    红线/HITL/兜底 → 下一步·Owner·证据 → 提醒
"""


class TalkBuilder:
    def __init__(self, industry_name):
        self.industry_name = industry_name
        self.data = {}

    def add(self, id, verdict, cost, speech, redline, hitl, nextstep, owner, evidence,
            confirmed='', todo=''):
        p = ['**B · 需复核** ｜ %s ｜ FDE 规范话术' % self.industry_name, '',
             '## 结论与代价', verdict, '> 代价：' + cost, '']
        if confirmed:
            p += ['## 已确认 / 待确认', '- 已确认：' + confirmed]
            if todo:
                p.append('- 待确认 `[需确认]`：' + todo)
            p.append('')
        p += ['## 落地话术（可直接说）', '> “' + speech + '”', '',
              '## 红线 · HITL · 兜底', '- 红线：' + redline, '- HITL / 兜底：' + hitl, '',
              '## 下一步 · Owner · 证据', '- 下一步：' + nextstep,
              '- Owner：' + owner, '- 证据：' + evidence, '',
              '## 提醒',
              '- 本话术为内部草稿（B），对外须 HITL 复核；数字标 `[需确认]` 的现场实测后再用。']
        self.data[id] = '\n'.join(p)

    def dump(self, path):
        import json
        with open(path, 'w', encoding='utf-8') as f:
            json.dump(self.data, f, ensure_ascii=False, indent=2)
        return len(self.data)
