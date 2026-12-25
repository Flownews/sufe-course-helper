# 上财选课助手（非官方 Agent Skill）

![CI](https://github.com/Flownews/sufe-course-helper/actions/workflows/ci.yml/badge.svg)

**用 AI 在你自己的浏览器里查上财的班级课表、培养计划、历史成绩和选课页全部可选课程，再结合上财锐评的评分与评价，整理成一份按你的考核偏好和时间安排的选课推荐表。**

> ⚠️ 非官方学生项目：与上海财经大学、教务处、上财锐评均无隶属、合作或授权关系。选课规则、开放时间、可选范围和教师评价，请以学校和选课系统的最新页面为准。

当前版本：v0.3.0（references 最后核对：2026-12-25）。

## 它能做什么

- 查询某学期、某班级的**班级课表**和**学生课表**。
- 读取**培养计划**，判断课程属于必修、选修，还是方向/个性化模块的学分。
- 查询**全校教学任务**，核对教学班、教师、学分、时间地点和容量。
- 按教务处选课指南判断**第一至四轮**分别能选什么。
- 翻完选课界面**全部分页**，按课程类别列出可选课程，而不是只看当前显示的 20 条。
- 把时间冲突、学分缺口和分页去重这类算术交给本地脚本复核，减少手算误差。
- 查**历史成绩单、培养计划和学业完成情况**，计算哪些模块的学分还不够。
- 按用户的时间和考核偏好（例如“论文 > 考试 > 小组作业”）给出选课组合、时间冲突检查和备选方案。
- 查询**上财锐评**的教师/课程评分与评论，整理给分口碑、考核方式、难度和工作量。
- 生成一张包含“推荐等级 + 证据强度”的选课对比表。

## 它不做什么

- 不代选课、退课、评教，不修改任何教务数据。
- 不索要或保存账号、密码、Cookie、Token。
- 不绕过登录、验证码、二次验证或选课范围限制。
- 不批量抓取或转载上财锐评内容，也不把评价数据打包进仓库。
- 不提供“包选上”“保绩点”的承诺。

## 依赖

- 一个支持 Agent Skills 的 AI 客户端（如 DeepSeek Harness、Claude Code 等）。
- 一个能操作你**已登录浏览器**的浏览器技能，推荐 [web-access](https://github.com/eze-is/web-access)。本仓库不自带浏览器驱动。
- Node.js 22+（用于 web-access 的脚本）；只跑本仓库 `scripts/` 下的确定性脚本时，Node.js 20+ 即可。
- Chromium 内核浏览器（Edge/Chrome）。
- 你的上财门户/EAMS 登录态。

浏览器和 web-access 的安装步骤见 [docs/setup-web-access.md](docs/setup-web-access.md)。

## 安装

### 快速开始（3 步）

不熟悉 Git 也能装：

1. 下载本仓库的 ZIP 并解压，或用 GitHub Desktop 克隆仓库。
2. 把解压后包含 `SKILL.md` 的 `sufe-course-helper` 目录放进你所用客户端的 skills 目录。
3. 确认浏览器已登录上财门户，然后在对话里直接提问。脚本是可选增强，需要 Node.js 20+。

下面是完整步骤，包含各客户端的目录位置。

1. 按 [docs/setup-web-access.md](docs/setup-web-access.md) 安装并确认 web-access 可用。
2. 把本仓库的 `sufe-course-helper` 文件夹放到你所用客户端能加载的 skills 目录中。仓库根目录的 `SKILL.md` 就是技能入口。
   - **DeepSeek Harness（DSH）**：放到用户 skills 目录，例如 Windows 的 `%USERPROFILE%\.dsh\skills\sufe-course-helper\SKILL.md`。
   - **Claude Code**：按该客户端文档放到 Agent Skills 目录（通常形如 `~/.claude/skills/`）。
   - 其他客户端：按它的技能导入方式加载本目录；核心入口始终是 `SKILL.md`。
3. 在对话中确认已经登录上财门户，然后直接提问。

## 示例

```text
我是<年级><学院><班级>，想查<学期>第一轮能选哪些课。
请只读查询班级课表、培养计划和全校教学任务，不要选课。
```

```text
把上面这些课里方向模块的两门课，从上财锐评按给分口碑、考核方式、难度做对比，
列出推荐顺序和信息来源；查不到的写“无数据”。
```

更多示例见 [examples/prompts.md](examples/prompts.md)，输出样式见 [examples/sample-output.md](examples/sample-output.md)。

```text
帮我查历史选课和培养计划，看看我本学期的学分缺口；
把选课界面所有页的可选课程按类别翻完，
在能填缺口的课程里按“论文优先、考试其次、小组作业最差”做推荐，
并检查和我现在已选课程的时间冲突。
```

## 工作方式

1. 技能要求 AI 先检查选课规则和当前学期状态。
2. 通过 web-access 操作你已登录的浏览器，从上财门户进入 EAMS，读取课表、培养计划、历史成绩和教学任务。
3. 需要全量可选课程时，翻完选课界面所有分页并按类别去重；需求解学分缺口时，再查成绩单和学业完成情况。
4. 需要口碑时访问上财锐评，按学院、学分、教师名单匹配课程，并标注样本量和证据强度；按用户声明的考核偏好排序。
5. 输出推荐方案和备选；没有对应评价就明确标“无数据”，不拿同名课程或其他教师的数据充数。
6. 全程只读，不提交选课/退课/评教。

## 确定性脚本（可选）

v0.3 起仓库带 4 个零依赖脚本，把容易算错的部分交给本地代码复核。脚本只读你交给它的文本或 JSON：不联网、不读取登录态、不点击页面，也不改变本 skill“只读、不代选课”的边界。

| 脚本 | 解决什么 |
| --- | --- |
| `scripts/parse-selection.mjs` | 解析选课页表格（TSV 或 HTML 片段），去重并按课程类别汇总，避免漏课或重复计数。 |
| `scripts/check-conflicts.mjs` | 检查候选课与已选课的时间冲突（周次 + 星期 + 节次，含单双周）。 |
| `scripts/audit-credits.mjs` | 按培养计划各模块计算学分缺口，并检查当前已选 + 新增是否超过学分上限。 |
| `scripts/selfcheck.mjs` | 自检 Node.js 版本、脚本入口和 fixtures 是否齐全。 |

```bash
npm test
node scripts/check-conflicts.mjs fixtures/schedule.sample.json
node scripts/audit-credits.mjs fixtures/degree-plan.sample.json --add 3,2,2
```

零依赖，不需要 `npm install`；`npm test` 直接调用 `node --test`。`fixtures/` 下全部是脱敏的示例数据，不含真实姓名、学号或成绩。参数与输出格式见 [docs/scripts.md](docs/scripts.md)。

## 数据来源与局限

- 上财门户、EAMS 的信息由你自己的登录会话读取；本仓库不保存这些数据。
- 上财锐评（`sufe.myrating.cn`）是第三方学生评价站，评价为主观内容，部分带“AI 转述”；存在样本小、过时、同名课程/教师页聚合多门课程等问题。
- 选课指南和页面规则会随学期变化。各 reference 都标了最后核对日期；请以最新页面为准。
- “学业完成情况”页可能有主修/双学位口径或部分模块未映射的问题；需要结合培养计划、成绩单、在修和已选课表交叉核对，不能只信一个页面的总数。
- 技能里记录了“真实点击门户应用”“全量翻页”“课程/教师页匹配”“第一、二轮按班级课表、第三、四轮才可能放开范围”等经验，这些经验有助于减少误判，但不能替代官方规则。

## 隐私与安全

- 本 skill 不向任何自建服务器发送数据，也没有遥测。
- AI 客户端本身可能把对话内容发送给你选择的大模型服务；这取决于你使用的客户端与模型配置。
- 不要把你或别人的姓名、学号、成绩、Cookie、Token、浏览器配置文件提交到仓库或 issue。
- 开启浏览器远程调试后，本机进程可以控制你已登录的浏览器；不用时请关闭调试开关。详见 [SECURITY.md](SECURITY.md) 和 [PRIVACY.md](PRIVACY.md)。

## 仓库结构

```text
sufe-course-helper/
├── SKILL.md                      # 技能入口
├── scripts/                      # 确定性脚本（零依赖，v0.3）
│   ├── parse-selection.mjs       # 解析/去重/按类别汇总选课表格
│   ├── check-conflicts.mjs       # 候选课与已选课的时间冲突
│   ├── audit-credits.mjs         # 培养计划模块缺口与学分上限
│   ├── selfcheck.mjs             # 环境与 fixtures 自检
│   └── lib/                      # 共用的解析与计算模块
├── fixtures/                     # 脱敏示例数据（示例，不是真实选课记录）
├── tests/                        # node --test 测试
├── .github/workflows/ci.yml      # GitHub Actions CI
├── references/                   # 站点知识、规则、注意事项
│   ├── selection-interface.md    # 选课页全量列表与时间冲突
│   ├── academic-audit.md         # 成绩单、培养计划、学分缺口
│   └── recommendation-workflow.md# 推荐流程与偏好权重
├── templates/                    # 输出模板
├── examples/                     # 示例提问与脱敏输出
├── docs/                         # 安装与维护文档
├── package.json                  # 测试、自检与演示命令入口
├── README.md
├── LICENSE
├── SECURITY.md
├── PRIVACY.md
├── DISCLAIMER.md
├── CONTRIBUTING.md
└── CHANGELOG.md
```

后续计划：

- v0.3（已完成）：确定性脚本、脱敏 fixtures、`node --test` 测试与 GitHub Actions CI。
- v0.4（计划）：DSH / Claude Code 插件封装、可选 CLI/MCP、安装体验与英文说明。

## 贡献

欢迎提交站点改版修复、脱敏后的规则变化和文档改进。提交前请阅读 [CONTRIBUTING.md](CONTRIBUTING.md)；不要提交个人数据、Cookie、密码或整站抓取的评论。提交代码或脚本改动前，请跑 `npm test` 与 `npm run selfcheck`。

## 许可与致谢

- 本仓库代码与文档采用 MIT License，见 [LICENSE](LICENSE)。
- 浏览器操作依赖 [eze-is/web-access](https://github.com/eze-is/web-access)（MIT），本仓库不内嵌其代码。
- 规则来源：上海财经大学教务处每学期《上海财经大学本科生选课指南》及上财门户/EAMS 页面。
- 课程口碑来源：[上财锐评](https://sufe.myrating.cn/)（第三方站点，非本项目所有）。

使用自动化访问学校系统前，请确认符合学校规定和网站条款。详见 [DISCLAIMER.md](DISCLAIMER.md)。
