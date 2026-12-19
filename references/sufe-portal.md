# 上财门户入口与应用

`last-verified: 2026-12-18`

门户地址：<https://portal.sufe.edu.cn/>（单页应用，应用中心常见地址带 `#/ServiceCenter`）。

## 入口路径

教务处指南给出的路径：

- 课表：上财门户 → 管理中心 → 教学管理系统 → 课程 → 我的课表（可切换班级课表、个人课表）
- 全校任务：上财门户 → 管理中心 → 教学管理系统 → 信息查询 → 全校任务
- 培养计划：上财门户 → 管理中心 → 教学管理系统 → 培养计划 → 我的计划
- 选课：上财门户 → 应用中心 → 教学 → 选课

也可以通过门户“应用中心”的快捷入口进入：

- **选课** → EAMS `stdElectCourse.action`
- **个人课表** → EAMS `courseTableForStd!courseTable.action`
- **全校教学任务** → EAMS `allTeachTaskSearch!arrangeInfoList.action`
- **全校培养计划** → EAMS `allMajorPlanSearch!search.action`

## 操作要点

- 门户应用入口点击后会 `window.open` 新标签页；**使用真实鼠标点击**（例如 web-access 的 `/clickAt`），不要只用 JS `el.click()`，否则可能因为缺少用户手势被浏览器拦截。
- 新标签页继承当前登录态；找不到新页时检查 `/targets` 中的新标签，而不是重复点击。
- 门户是单页应用；不要靠硬编码 URL 进入 EAMS 深链，优先从门户入口进入。直接 GET 某些 EAMS 页面可能提示“未开放课表”或缺少会话参数。
- 只操作与任务相关的应用；不要翻看用户的其余标签页。

## 登录与授权

- 如果门户跳到登录页、验证码或二次验证，请用户在浏览器里完成，再回到门户重试。
- 不要读取或输出 Cookie、Token、密码；不要要求用户把凭据发到聊天里。
- 任务完成后关闭自己打开的新标签页，保留用户原有的门户/课表标签。
