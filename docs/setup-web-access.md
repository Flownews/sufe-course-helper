# 安装 web-access 并准备浏览器

本 skill 不自带浏览器驱动，推荐搭配 [eze-is/web-access](https://github.com/eze-is/web-access)。也可以使用其他能操作已登录浏览器的技能，但需要相应调整操作方式。

## 1. 准备环境

- Node.js 22+；
- Chromium 内核浏览器（Edge、Chrome、Brave、Arc、Dia 等；本项目主要在 Windows + Edge 上验证）；
- 使用你**本人的账号**登录上财门户/EAMS；
- 按客户端要求安装本 skill。

## 2. 安装 web-access

按照 web-access 仓库的 README 安装该 skill，并确认它的前置检查能通过。安装后通常会有：

- 一个用户配置目录：`~/.web-access/`（Windows：`%USERPROFILE%\.web-access\`）；
- 配置文件：`config.env`，其中 `WEB_ACCESS_BROWSER` 指向你日常浏览器的用户数据目录；
- 本地浏览器代理，默认监听 `http://localhost:3456`；
- 前置检查脚本 `scripts/check-deps.mjs`。

> 如果你使用 DSH，也可以把本仓库放到 DSH 的用户 skills 目录（例如 Windows 的 `%USERPROFILE%\.dsh\skills\sufe-course-helper`）；web-access 需另行安装。不同客户端/版本的 skills 路径以客户端文档为准。

## 3. 打开浏览器远程调试

以 Edge 为例：

1. 打开浏览器；
2. 地址栏输入 `edge://inspect/#remote-debugging`；
3. 勾选 **Allow remote debugging for this browser instance**；
4. 如页面要求重启浏览器，请先保存好你的工作后重启；
5. 确认 web-access 的前置检查能连上该浏览器。

Chrome 使用 `chrome://inspect/#remote-debugging`。不同浏览器版本入口可能不同，具体以 web-access 文档和浏览器页面为准。

## 4. 验证

- 先用只读、公开的小页面验证浏览器可以操作；
- 再打开上财门户，确认已登录；
- 不要在浏览器里放你不想让 AI 看到的内容；任务完成后关闭自己新建的标签页。

## 安全提示

- 开启远程调试后，本机进程可以控制你已登录的浏览器，并读取其中的页面数据。web-access 的代理和浏览器调试端口应仅在本机使用，不要暴露到局域网/公网。
- 不需要使用本 skill 时，可以在 `edge://inspect/#remote-debugging` 取消勾选。
- 本 skill 不读取、不索要密码、Cookie、Token；遇到登录/验证码/二次验证请自己操作。
- 使用自动化访问学校系统前，请确认符合学校规定；详见 [DISCLAIMER.md](../DISCLAIMER.md)。

## 依赖说明

- web-access 的安装、配置和版本兼容性以它自己的仓库说明为准；本项目只记录搭配使用经验。
- 如果你使用的不是 web-access，请保留“复用用户现有登录态、真实点击门户应用、只读、冲突时停下”的原则，并相应修改站点操作细节。
