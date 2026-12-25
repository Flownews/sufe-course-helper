# 确定性脚本（scripts/）

本仓库的 `scripts/` 提供 4 个**零依赖**的 Node.js 命令行工具，把选课过程中最容易数错的三件事——**时间冲突、学分缺口、分页去重**——固定成可复现的计算：

- 同一份课表，人工比对和脚本比对必须得到同样的冲突清单；
- 同一份培养计划，学分缺口不能因为“在修/已选”口径不同而反复变化；
- 选课页分页时同一条教学任务可能出现在相邻两页，去重规则必须稳定。

脚本只做“确定性算术与文本解析”，不判断数据真假，也不替你做决定。

## 数据从哪来

1. AI 通过 web-access 在你的**已登录浏览器**里读取上财门户 / EAMS / 选课页；
2. AI 把页面上的表格复制成 **TSV 文本**、把 HTML 片段保存为 **HTML 文件**，或把课表/培养计划整理成 **JSON**，写到**本地临时文件**（例如 `%TEMP%` 下）；
3. 你把这些本地文件路径交给脚本；脚本只读取本地文本，**不联网、不读取 Cookie/Token/登录态**。

> ⚠️ 这些临时文件可能包含你的个人课表与学分信息，属于个人数据。**不要**把它们提交到仓库、issue 或任何公开渠道；`fixtures/` 里只有脱敏后的示例数据。

## 通用约定

- 环境：Node.js **>= 20**，ESM（`package.json` 已设置 `"type": "module"`），无需 `npm install`。
- Windows / macOS / Linux 均可直接运行：`node scripts/<script>.mjs ...`，不依赖 shebang。
- 退出码统一为：
  - `0`：正常完成（`check-conflicts --fail-on-conflict` 发现冲突时除外，见下）；
  - `1`：文件读取失败、JSON 解析失败、数据格式错误，或存在冲突（仅 `--fail-on-conflict`）；
  - `2`：参数错误（缺文件、未知参数、`--add` 数字非法等）。
- 输出为中文；`--json` 用于把结果交给其他程序，默认输出为 Markdown 表格。
- 所有示例数据来自 `fixtures/`（脱敏示例，非真实课表）。

---

## 1. parse-selection.mjs

解析选课页“可选课程”表格，按 `lessonId` 去重后输出 JSON 或按课程类别汇总的中文摘要。

```bash
node scripts/parse-selection.mjs <file> [--html|--tsv] [--summary] [--out <path>]
```

- 按扩展名自动判断：`.html` / `.htm` 用 HTML 解析，其他扩展名按 TSV 解析；`--html` / `--tsv` 可强制指定。
- 默认输出 JSON：`{ stats, courses }`，其中 `stats` 含 `raw`（原始行数）、`unique`（去重后门数）、`duplicates`（重复行数）、`credits`（总学分）。
- `--summary`：输出中文 Markdown 摘要（类别表格 + 合计门数与学分）。
- `--out <path>`：把 JSON 写到指定文件，并在 stdout 提示路径；与 `--summary` 同时使用时，摘要打印到 stdout、JSON 写入文件。

示例（`npm run demo:selection`）：

```bash
node scripts/parse-selection.mjs fixtures/selection.sample.tsv --summary
```

```text
### 选课页解析摘要

- 来源文件：`fixtures/selection.sample.tsv`
- 解析方式：TSV 文本
- 原始记录：7 条；去重后：6 门；重复行：1 条

| 课程类别 | 门数 | 学分 |
| --- | ---: | ---: |
| 思政必修 | 1 | 1 |
| 通识模块二 | 1 | 2 |
| 通识模块三 | 1 | 2 |
| 通识模块五 | 1 | 2 |
| 专业方向模块 | 2 | 6 |
| **合计** | **6** | **13** |
```

`--out` 示例：

```bash
node scripts/parse-selection.mjs fixtures/selection.sample.html --out ./selection.json
# 已写出 JSON 文件：C:\...\selection.json
```

---

## 2. check-conflicts.mjs

检查候选课程与基线（已选/在修）课程的时间冲突，输出中文 Markdown 表格。

```bash
node scripts/check-conflicts.mjs <file.json> [--json] [--fail-on-conflict]
node scripts/check-conflicts.mjs <base.json> <candidate.json> [--json] [--fail-on-conflict]
```

- 单文件模式：JSON 同时包含 `selected`（基线）与 `candidates`（候选）两个数组。
- 双文件模式：第一个文件是基线课程数组（或含 `selected` 的对象），第二个是候选课程数组（或含 `candidates` 的对象）。
- `--json`：输出 `findConflicts` 的原始结构 `{ conflicts, unknowns, checked }`。
- `--fail-on-conflict`：存在冲突时退出码为 `1`，便于 CI 或批处理判断；默认即使有冲突也退出 `0`。

示例（`npm run demo:conflicts`）：

```bash
node scripts/check-conflicts.mjs fixtures/schedule.sample.json
```

```text
## 时间冲突检查

- 输入：`fixtures/schedule.sample.json`
- 基线（已选/在修）：4 门课程 / 4 个时间块
- 候选：6 门课程 / 7 个时间块

| 候选课程 | 冲突时段 | 冲突周次 | 与哪门已选课冲突 |
| --- | --- | --- | --- |
| 财务会计（C1） | 周三 第7节 | 第1-12周 | 专业必修（示例）（S4） |
| 思辨与创新（C3） | 周一 第3-4节 | 第1-16周 | 广告与社会（S1） |
| 西方美术史（C4） | 周四 第5节 | 第1-10周 | 毛泽东思想概论（示例）（S2） |
| 心理学与生活（C5） | 周一 第12-13节 | 第1-10周 | 体育（示例）（S3） |

共 4 处冲突，请调整候选课程或备选方案。
```

无冲突时输出“未发现时间冲突。”；若课程安排无法解析出节次（如只写了“周三下午”），会在“未能解析的课程安排”一节单独列出，提示人工核对，这些时间块**不参与**冲突判断。

---

## 3. audit-credits.mjs

按培养计划模块计算学分缺口，并检查“已选 + 新增”是否超过学期学分上限。

```bash
node scripts/audit-credits.mjs <plan.json> [--add 3,2,2] [--json]
```

- 表格列：模块 / 要求 / 已获 / 在修 / 已选 / 缺口 / 状态；状态为 `已覆盖`、`部分`、`未开始`。
- 汇总行给出培养计划**要求 / 已覆盖 / 仍缺**的总学分。
- 当计划同时提供 `maxCredits` 与 `selectedCredits` 且传了 `--add` 时，用 `checkCreditCap` 输出“已选 + 新增 = 合计 / 上限，是否超限”。
- 最后按缺口从大到小列出“优先补”清单；计划数据自相矛盾时（例如 `selectedCredits` 与各模块 `selected` 合计不一致）会在“提示”一节给出警告。
- `--json`：输出 `auditPlan` 的原始结构（不包含 Markdown）。

示例（`npm run demo:credits`）：

```bash
node scripts/audit-credits.mjs fixtures/degree-plan.sample.json --add 3,2,2
```

```text
## 学分缺口检查

- 来源文件：`fixtures/degree-plan.sample.json`
- 培养计划：示例培养计划（仅用于演示脚本），2026-2027-2

| 模块 | 要求 | 已获 | 在修 | 已选 | 缺口 | 状态 |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| 通识限选（七选四） | 8 | 0 | 0 | 0 | 8 | 未开始 |
| 思想政治理论 | 15 | 12 | 0 | 2 | 1 | 部分 |
| 通识选修 | 2 | 0 | 2 | 0 | 0 | 已覆盖 |
| 艺术类 | 2 | 0 | 0 | 0 | 2 | 未开始 |
| 专业方向模块 | 15 | 0 | 0 | 3 | 12 | 部分 |
| 专业基础 | 12.5 | 0 | 0 | 0 | 12.5 | 未开始 |
| **合计** | **54.5** | **12** | **2** | **5** | **35.5** | |

**汇总**：要求 54.5 学分，已覆盖 19 学分，仍缺 35.5 学分。

### 学分上限

已选 17.5 + 新增 7 = 合计 24.5 / 上限 30，未超限（还可选 5.5 学分）。

### 优先补（按缺口从大到小）

1. 专业基础：还缺 12.5 学分（已覆盖 0/12.5）
2. 专业方向模块：还缺 12 学分（已覆盖 3/15）
3. 通识限选（七选四）：还缺 8 学分（已覆盖 0/8）
4. 艺术类：还缺 2 学分（已覆盖 0/2）
5. 思想政治理论：还缺 1 学分（已覆盖 14/15）
```

---

## 4. selfcheck.mjs

环境自检，无参数；适合在首次使用或更新仓库后运行。

```bash
node scripts/selfcheck.mjs   # 或 npm run selfcheck
```

依次检查：

1. Node 主版本 >= 20；
2. 必需文件存在：`SKILL.md`、`README.md`、`package.json`、`scripts/lib/` 下 3 个模块、4 个 fixtures；
3. 用 fixtures 做冒烟解析：选课 TSV 去重后 6 门 / 13 学分、HTML 6 条、课表 4 处冲突、培养计划 6 个模块且仍缺 35.5 学分。

每项输出 `PASS` / `FAIL`，任一项失败退出码为 `1`；自检不联网。

示例输出：

```text
上财选课助手 v0.3 环境自检
Node: v24.15.0
仓库：C:\...\sufe-course-helper

[PASS] Node 主版本 >= 20：当前 v24.15.0
[PASS] 必需文件存在：共 10 个文件齐全
[PASS] selection TSV 冒烟解析：原始 7 条 → 去重后 6 门 / 13 学分（重复 1 条）
[PASS] selection HTML 冒烟解析：原始 6 条 → 去重后 6 条
[PASS] schedule 冲突冒烟检查：4 处冲突（基线 4 门 / 候选 6 门）
[PASS] degree-plan 学分冒烟审计：6 个模块，仍缺 35.5 学分

全部 6 项检查通过。
```

---

## 数据 schema

### 课程对象（课表 / 候选课程）

```json
{
  "lessonId": "L001",
  "code": "FIN201",
  "name": "财务会计",
  "category": "专业方向模块",
  "credits": 3,
  "teacher": "示例教师甲",
  "enrolled": 35,
  "capacity": 90,
  "arrangements": "周三第6-7节{1-12周};周五第8-9节{1-12周}"
}
```

- `lessonId`：教学班/课程序号，去重与冲突报告的主键；缺失时退化为按代码+名称+教师+时间去重。
- `arrangements`：课程安排原文；冲突脚本也接受已解析的时间块数组，或 `time` 字段。
- 其余字段（`code`、`teacher`、`enrolled`、`capacity` 等）仅用于展示，不参与冲突/学分计算。

### 培养计划对象

```json
{
  "program": "示例培养计划",
  "semester": "2026-2027-2",
  "maxCredits": 30,
  "selectedCredits": 17.5,
  "modules": [
    { "id": "major-dir", "name": "专业方向模块", "required": 15, "earned": 0, "inProgress": 0, "selected": 3 }
  ]
}
```

- `required`：模块毕业要求学分；`earned`：已获学分；`inProgress`：在修学分；`selected`：本学期已选学分。
- 缺口 = `max(0, required - (earned + inProgress + selected))`。
- `maxCredits` 是**每学期选课上限**，不是毕业要求，两者不要混用。

---

## 边界与已知限制

- **节次必须带“节”字**：`周一第3-4节` 能识别；`周一3-4`、`周一下午` 会被标记为“未能解析”，不参与冲突判断。
- **未写周次按第 1-20 周保守判断**：缺少周次时会标记“周次未写（按整学期保守判断）”，宁可多报冲突，也不少报。
- **单双周**：`(单周)` / `单周` / `(双周)` 等写法会参与判断；单周课与双周课不算冲突。
- **超容量不等于选不上**：`enrolled > capacity` 只说明当前已选人数超过上限，第一轮等阶段仍可能因退课/扩容而选中，脚本不会据此判定“不能选”。
- **分页重复行按 lessonId 去重**：同一条教学任务在相邻分页重复出现时只保留一条；若页面没有 lessonId，则退化为按代码+名称+教师+时间组合去重，可能把同一门课的不同教学班当成不同记录，请人工确认。
- 脚本不校验数据来源真假，也不判断选课规则（轮次、先修、限选等）；这些仍需按教务处最新指南和你自己的页面核对。

以上脚本只做**只读、可复现的计算**，不改变“不代选课、不退课、不评教、不保存登录态”的边界。
