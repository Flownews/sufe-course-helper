# Security Policy

## Supported versions

当前支持 v0.1.x。

## Reporting a vulnerability

请不要在公开 issue 中粘贴以下内容：

- 学号、姓名、成绩、个人课表等个人信息；
- Cookie、Token、密码、浏览器配置或带登录态的截图；
- 可稳定复现的绕过登录/验证码/选课限制的方法。

请通过仓库的 **Security → Report a vulnerability**（GitHub 私密漏洞报告）联系维护者。若仓库尚未开启该功能，请只提交一条不含敏感细节的 issue，说明“需要私密报告渠道”。

## 本项目关注的安全边界

- 默认只读：不代选课、不退课、不评教、不修改教务数据。
- 不保存凭证：不写入密码、Cookie、Token 或浏览器数据目录。
- 不绕过访问控制：不做验证码识别、登录绕过、接口越权或非常规抓取。
- 浏览器远程调试本身会将已登录浏览器暴露给本机进程。维护和使用时请确认调试端口只在本机使用，不需要时关闭。参考 [docs/setup-web-access.md](docs/setup-web-access.md)。

## Out of scope

- 上财门户、EAMS、上财锐评等第三方站点自身的安全问题；
- 用户主动在提示词、issue 或提交中泄露的个人信息；
- 其他第三方技能（如 web-access）的漏洞，请向对应项目报告。
