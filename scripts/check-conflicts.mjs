// 检查候选课程与基线（已选/在修）课程的时间冲突，用中文 Markdown 表格输出。
// 零依赖、不联网；只读取本地 JSON，不读取登录态，不代选课。

import fs from 'node:fs';
import { findConflicts, DAY_NAMES, PARITY } from './lib/schedule.mjs';

const USAGE = `用法：
  node scripts/check-conflicts.mjs <file.json> [--json] [--fail-on-conflict]
  node scripts/check-conflicts.mjs <base.json> <candidate.json> [--json] [--fail-on-conflict]

  <file.json>       同时包含 selected（基线）与 candidates（候选）两个数组
  <base.json>       第一个文件：基线课程数组，或含 selected 的对象
  <candidate.json>  第二个文件：候选课程数组，或含 candidates 的对象
  --json            输出 findConflicts 的原始 JSON 结构
  --fail-on-conflict  存在冲突时退出码为 1（便于 CI/脚本判断）
  -h, --help        显示本帮助

退出码：0 无冲突或未开启 --fail-on-conflict；1 存在冲突或文件读取/解析失败；2 参数错误。`;

const BASE_KEYS = ['selected', 'selectedCourses', 'base', 'baseline'];
const CANDIDATE_KEYS = ['candidates', 'candidate', 'prospective'];

function fail(message, code) {
  console.error(message);
  process.exit(code);
}

function parseArgs(argv) {
  const options = { files: [], json: false, failOnConflict: false, help: false };

  for (const arg of argv) {
    if (arg === '-h' || arg === '--help') options.help = true;
    else if (arg === '--json') options.json = true;
    else if (arg === '--fail-on-conflict') options.failOnConflict = true;
    else if (arg.startsWith('-')) fail(`未知参数：${arg}\n\n${USAGE}`, 2);
    else options.files.push(arg);
  }

  return options;
}

function readJson(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  } catch (error) {
    fail(`读取失败：${file}\n${error.message}`, 1);
  }

  try {
    return JSON.parse(text);
  } catch (error) {
    fail(`JSON 解析失败：${file}\n${error.message}`, 1);
  }
}

function findArray(data, keys) {
  for (const key of keys) {
    if (Array.isArray(data?.[key])) return data[key];
  }
  return null;
}

// 文件既可以是课程数组，也可以是 { selected/candidates: [...] } 之类的对象。
function extractCourses(data, role, file) {
  if (Array.isArray(data)) return data;
  const keys = role === 'base' ? BASE_KEYS : CANDIDATE_KEYS;
  const courses = findArray(data, keys);
  if (courses) return courses;

  const roleLabel = role === 'base' ? '基线（selected）' : '候选（candidates）';
  fail(`文件 ${file} 中找不到${roleLabel}课程数组。`, 1);
}

// 兼容 lessonId/code 作为课程标识，同时保留 arrangements/time 等原始字段。
function normalizeCourses(courses) {
  return courses.map((course, index) => {
    const item = course && typeof course === 'object' ? course : {};
    return {
      ...item,
      id: item.id ?? item.lessonId ?? item.code ?? null,
      name: item.name ?? item.courseName ?? `（第 ${index + 1} 门课程）`,
    };
  });
}

function label(id, name) {
  const safeName = String(name ?? '').replace(/\|/g, '\\|') || '（未命名课程）';
  const safeId = id == null ? '' : String(id).replace(/\|/g, '\\|');
  return safeId ? `${safeName}（${safeId}）` : safeName;
}

function formatPeriod(conflict) {
  const dayName = DAY_NAMES[conflict.day] ?? `周${conflict.day}`;
  const periods =
    conflict.periodStart === conflict.periodEnd
      ? `第${conflict.periodStart}节`
      : `第${conflict.periodStart}-${conflict.periodEnd}节`;
  return `${dayName} ${periods}`;
}

function formatWeeks(conflict) {
  const weeks =
    conflict.weekStart === conflict.weekEnd
      ? `第${conflict.weekStart}周`
      : `第${conflict.weekStart}-${conflict.weekEnd}周`;
  if (conflict.parity === PARITY.ODD) return `${weeks}（单周）`;
  if (conflict.parity === PARITY.EVEN) return `${weeks}（双周）`;
  return weeks;
}

function renderMarkdown(result, files) {
  const { conflicts, unknowns, checked } = result;
  const lines = [
    '## 时间冲突检查',
    '',
    `- 输入：${files.map((file) => `\`${file}\``).join('、')}`,
    `- 基线（已选/在修）：${checked.baseCourses} 门课程 / ${checked.baseBlocks} 个时间块`,
    `- 候选：${checked.candidateCourses} 门课程 / ${checked.candidateBlocks} 个时间块`,
    '',
  ];

  if (conflicts.length === 0) {
    lines.push('未发现时间冲突。');
  } else {
    lines.push(
      '| 候选课程 | 冲突时段 | 冲突周次 | 与哪门已选课冲突 |',
      '| --- | --- | --- | --- |',
    );
    for (const conflict of conflicts) {
      lines.push(
        `| ${label(conflict.candidateId, conflict.candidateName)} | ${formatPeriod(conflict)} | ${formatWeeks(conflict)} | ${label(conflict.baseId, conflict.baseName)} |`,
      );
    }
    lines.push('', `共 ${conflicts.length} 处冲突，请调整候选课程或备选方案。`);
  }

  if (unknowns.length > 0) {
    lines.push(
      '',
      '## 未能解析的课程安排',
      '',
      '以下时间块缺少可识别的节次，未参与冲突判断，请人工核对：',
      '',
    );
    for (const unknown of unknowns) {
      lines.push(`- ${label(unknown.id, unknown.name)}：\`${unknown.raw}\``);
    }
  }

  return lines.join('\n');
}

function main() {
  const options = parseArgs(process.argv.slice(2));

  if (options.help) {
    console.log(USAGE);
    return 0;
  }
  if (options.files.length === 0) fail(`缺少输入文件。\n\n${USAGE}`, 2);
  if (options.files.length > 2) fail(`最多接受两个输入文件。\n\n${USAGE}`, 2);

  let baseCourses;
  let candidateCourses;

  if (options.files.length === 1) {
    const data = readJson(options.files[0]);
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      fail(`文件 ${options.files[0]} 需要是包含 selected 与 candidates 两个数组的 JSON 对象。`, 1);
    }
    baseCourses = findArray(data, BASE_KEYS);
    candidateCourses = findArray(data, CANDIDATE_KEYS);
    if (!baseCourses || !candidateCourses) {
      fail(`文件 ${options.files[0]} 需要同时包含 selected 与 candidates 两个数组。`, 1);
    }
  } else {
    baseCourses = extractCourses(readJson(options.files[0]), 'base', options.files[0]);
    candidateCourses = extractCourses(readJson(options.files[1]), 'candidates', options.files[1]);
  }

  const result = findConflicts(normalizeCourses(baseCourses), normalizeCourses(candidateCourses));

  if (options.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(renderMarkdown(result, options.files));
  }

  return options.failOnConflict && result.conflicts.length > 0 ? 1 : 0;
}

process.exitCode = main();
