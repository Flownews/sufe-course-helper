# Contributing

感谢愿意改进这个项目。提交前请先阅读本文件、[SECURITY.md](SECURITY.md) 和 [PRIVACY.md](PRIVACY.md)。

## 欢迎的贡献

- 学校页面改版后的**脱敏**选择器/流程更新；
- 选课规则变化（请附上来源和日期）；
- 更清晰的提示词、输出模板和安装文档；
- 浏览器侧提取脚本、测试和文档修正；
- 对隐私、安全和错误处理的改进。

## 不要提交

- 真实姓名、学号、个人课表、成绩、手机号、邮箱；
- 账号、密码、Cookie、Token、API Key、浏览器配置文件；
- 上财锐评整站抓取的评论数据，或大段搬运官方指南原文；
- 代选课/退课/评教的自动化脚本；
- 绕过登录、验证码或选课范围限制的代码。

## 更新站点知识

1. 使用你自己的账号，只读验证；
2. 先确认不是登录失效、学期切换或页面暂态；
3. 更新对应 reference，写明修改原因，并更新文件开头的 `last-verified`；
4. 不要保留任何个人数据或只在你的会话里有效的 ID、Token、Cookie；
5. 如涉及学期 ID、日期、班级/教学班样例，标记为“示例”，并确保主流程从页面动态读取；
6. 在 [CHANGELOG.md](CHANGELOG.md) 记录变化；必要时提升版本号。

## 代码与文档风格

- 中文为主，术语与 URL 保留原文；
- 不编造数据；没有数据时明确写“无数据/未收录”；
- 只读优先；任何可能改变教务数据的操作都不要加入；
- 评论引用要克制、脱敏，聚焦考核/给分/难度，不放大针对个人的攻击性内容。

## 运行检查

改脚本、fixtures 或解析逻辑后，在本地跑：

```bash
npm test                 # node --test（自动发现 tests/ 下的测试文件）
npm run selfcheck        # 环境、脚本入口与 fixtures 自检
npm run demo:conflicts   # 时间冲突演示
npm run demo:credits     # 学分缺口演示
npm run demo:selection   # 选课表格解析/去重演示
```

零依赖，不需要 `npm install`，只需要 Node.js 20+。

- 新增或修改 `fixtures/` 时必须脱敏：只放示例课程名、虚构教师名和示例学分，不得包含真实姓名、学号、成绩、Cookie 或 Token。
- 提 PR 前确认 CI 通过（GitHub Actions 会跑 `npm test` 与 `node scripts/selfcheck.mjs`）；本地能复现失败时，先修好再提交。

## 提交 PR

- 说明改了什么、如何验证；
- 提供脱敏证据（页面结构说明、fixtures 或截图打码）；
- 确认没有提交 [.gitignore](.gitignore) 之外的个人数据或凭证。
