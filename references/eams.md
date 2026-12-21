# EAMS 课表、培养计划与全校任务

`last-verified: 2026-12-21`

域名：`eams.sufe.edu.cn`。页面为 Struts2/Beangle 风格，部分操作通过表单 POST 或页内 `fetch` 完成。

## 1. 课表（班级课表 / 学生课表）

页面：`/eams/courseTableForStd!courseTable.action`

- 入口：上财门户的“个人课表”应用。直接 GET 这个地址可能显示“未开放课表”；优先从门户进入。
- 页面表单 `courseTableForm` 内有：
  - `#courseTableType`（`setting.kind`）：`std` = 学生课表，`class` = 班级课表；
  - `#semesterCalendar_year` 和 `#semesterCalendar_term`（`semester.id`）；
  - 页面脚本 `searchTable()` 会提交表单，切换类型、周次或学期；它使用的 `ids` 参数由页面会话生成，**不要猜测或改写**；
  - 班级课表/学生课表是不同视图；班级课表按班级列出课程。
- 班级课表会按模块显示课程和“应选 X 学分”。注意区分：
  - 班级课表里直接列出的课程（本轮重要依据）；
  - 培养计划里列出但当前班级课表没有的课程（可能是别的学期、其他方向或未开课）。

## 2. 全校教学任务

页面：`/eams/allTeachTaskSearch!arrangeInfoList.action`

- 从门户“全校教学任务”进入；默认通常显示当前学期。
- 页内表单 `taskForm` 的常用字段：
  - `lesson.semester.id`：学期 ID（需从页面下拉框读取，不要硬编码）；
  - `lesson.project.id`：项目（本科生通常为 `1`，以页面为准）；
  - `lesson.course.code`：课程代码；
  - `lesson.course.name`：课程名称；
  - `lesson.no`：课程序号；
  - `lesson.teachClass.name`：教学班名称（可以是班级名/关键词）；
  - 其他：年级、院系、教师、时间等。
- 查询结果是服务端返回的 grid 片段（表格行）。结果行的“教学班”列可能用 `span[title]` 保存**完整**班级名单，表格可见文字会被截断。
- 如果结果超过一页，可以给 POST 参数加 `pageNo` 和 `pageSize`（例如 `pageSize=100`）来取更多；页面底部脚本会显示 `pageInfo(当前页, 每页条数, 总数)`。
- 判断某个教学班是否包含目标班级：看“教学班”列的 span `title` 完整名单，而不是截断的可见文本。
- 同一个课程代码可能对应多个教学班/教师；第一、二轮只关注班级课表中属于本班的教学班。

## 3. 培养计划

搜索页：`/eams/allMajorPlanSearch!search.action`

- 可按年级、学历层次、学生类别、院系、专业/方向筛选；具体选项值以页面下拉框为准。
- 计划详情通过 `/eams/allMajorPlanSearch!info.action?planId=...` 打开。
- 计划表按教学模块列出课程和学分，通常有第 1–8 学期的列标记（√）以及“学分小计/选修学分”等汇总。
- 判断“必选还是选修”要看模块标题和学分汇总，例如“个性化培养模块—拔尖型—专业方向模块”可能是选修学分模块，内部列出多门课，不等于每门都必选。
- **培养计划的建议学期 ≠ 当前实际开课**。某门计划内的课在当前学期没有面向本班的班级/教学班时，不能当作当前可选课程。
- 学期 ID、计划 ID、院系/专业 ID 都是动态的；以页面选项和 URL 为准。

## 4. 选课页

页面：`/eams/stdElectCourse.action`

- 从门户“选课”应用打开。
- 未开放时通常只显示当前学期、轮次、开放时间、选退课时间和注意事项，没有可选课程列表。
- 开放后“进入选课”会打开 `stdElectCourse!defaultPage.action?electionProfile.id=...`；其中“可选课程”列表按页显示、按类别分组，详见 [selection-interface.md](selection-interface.md)。
- 页面结构可能变化；应以当页为准，并遵守本 skill 的只读边界：**不要提交选课/退课**。
- 选课限制（如“必须先完成评教”“不开放重修”“不允许时间冲突/超学分”“英语等级检查”等）是具体学期/页面显示的条件，不要当作永久通用规则。

## 5. 成绩查询与学业完成情况

- 成绩查询：门户“成绩查询” → `/eams/teach/grade/course/person.action`；全部学期需触发“所有学期成绩”（`historyCourseGrade`），结果 URL 形式为 `person!historyCourseGrade.action?projectType=MAJOR`。
- 学业完成情况：门户“学业规划” → `/tch/studyCheck/courseFinishInfo/planCompletion.jsp`。
- 这两个页面与培养计划的详细核对方法见 [academic-audit.md](academic-audit.md)。

## 自动化提示

- 使用浏览器内 `fetch`/DOM 读取时，保持用户当前登录会话；不要复制 Cookie 或构造未经验证的接口。
- 如果页面结构/字段名变化，以实际页面为准，并更新本文件。
- 查询完成后关闭自己创建的标签页。
