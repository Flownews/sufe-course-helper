// 解析选课页表格（TSV 文本或 HTML 片段），按 lessonId 去重后输出 JSON 或中文摘要。
// 零依赖、不联网、不读取登录态；只吃本地文本，不代选课。

import fs from 'node:fs';
import path from 'node:path';
import {
  parseTsv,
  parseHtml,
  normalizeRecords,
  totalCredits,
  summarizeByCategory,
} from './lib/selection.mjs';

const USAGE = `用法：
  node scripts/parse-selection.mjs <file> [--html|--tsv] [--summary] [--out <path>]

  <file>       本地表格文件：.html/.htm 按 HTML 解析，其他按 TSV 解析
  --html       强制按 HTML 解析
  --tsv        强制按 TSV 解析
  --summary    输出中文 Markdown 摘要（按课程类别统计门数与学分）
  --out <path> 把 JSON 写到指定文件，并在 stdout 提示路径
  -h, --help   显示本帮助

退出码：0 成功；1 文件读取/解析失败；2 参数错误。`;

function fail(message, code) {
  console.error(message);
  process.exit(code);
}

function parseArgs(argv) {
  const options = { file: null, mode: null, summary: false, out: null, help: false };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      options.help = true;
    } else if (arg === '--html' || arg === '--tsv') {
      const mode = arg === '--html' ? 'html' : 'tsv';
      if (options.mode && options.mode !== mode) {
        fail(`--html 与 --tsv 不能同时使用。\n\n${USAGE}`, 2);
      }
      options.mode = mode;
    } else if (arg === '--summary') {
      options.summary = true;
    } else if (arg === '--out') {
      const value = argv[i + 1];
      if (!value || value.startsWith('-')) {
        fail(`--out 需要紧跟一个输出文件路径。\n\n${USAGE}`, 2);
      }
      options.out = value;
      i += 1;
    } else if (arg.startsWith('-')) {
      fail(`未知参数：${arg}\n\n${USAGE}`, 2);
    } else if (options.file) {
      fail(`只能指定一个输入文件（多余参数：${arg}）。\n\n${USAGE}`, 2);
    } else {
      options.file = arg;
    }
  }

  return options;
}

function fmtNumber(value) {
  const number = Math.round(Number(value) * 100) / 100;
  return String(number);
}

function escapeCell(text) {
  return String(text ?? '').replace(/\|/g, '\\|');
}

// 输出中文 Markdown 摘要：类别表格 + 合计门数与学分。
function renderSummary(file, modeLabel, parsedCount, normalized) {
  const { records, duplicates, stats } = normalized;
  const categories = summarizeByCategory(records);
  const credits = totalCredits(records);
  const unparsed = records.filter((record) => record.unparsedArrangement).length;

  const lines = [
    '### 选课页解析摘要',
    '',
    `- 来源文件：\`${file}\``,
    `- 解析方式：${modeLabel}`,
    `- 原始记录：${parsedCount} 条；去重后：${stats.unique} 门；重复行：${duplicates.length} 条`,
    '',
    '| 课程类别 | 门数 | 学分 |',
    '| --- | ---: | ---: |',
  ];

  for (const group of categories) {
    lines.push(`| ${escapeCell(group.category)} | ${group.courses} | ${fmtNumber(group.credits)} |`);
  }
  lines.push(`| **合计** | **${stats.unique}** | **${fmtNumber(credits)}** |`);

  if (unparsed > 0) {
    lines.push(
      '',
      `> 注意：有 ${unparsed} 门课程的“课程安排”未能解析，做时间冲突检查前请人工核对。`,
    );
  }

  return lines.join('\n');
}

function main() {
  const options = parseArgs(process.argv.slice(2));

  if (options.help) {
    console.log(USAGE);
    return 0;
  }
  if (!options.file) {
    fail(`缺少输入文件。\n\n${USAGE}`, 2);
  }

  const file = options.file;
  const extension = path.extname(file).toLowerCase();
  const mode = options.mode ?? (extension === '.html' || extension === '.htm' ? 'html' : 'tsv');
  const modeLabel = mode === 'html' ? 'HTML 表格' : 'TSV 文本';

  let text;
  try {
    text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  } catch (error) {
    fail(`读取失败：${file}\n${error.message}`, 1);
  }

  let parsed;
  try {
    parsed = mode === 'html' ? parseHtml(text) : parseTsv(text);
  } catch (error) {
    fail(`解析失败：${file}\n${error.message}`, 1);
  }

  const normalized = normalizeRecords(parsed);
  const payload = {
    stats: {
      raw: normalized.stats.raw,
      unique: normalized.stats.unique,
      duplicates: normalized.stats.duplicates,
      credits: totalCredits(normalized.records),
    },
    courses: normalized.records,
  };

  if (options.summary) {
    console.log(renderSummary(file, modeLabel, parsed.length, normalized));
  }

  if (options.out) {
    try {
      fs.writeFileSync(options.out, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    } catch (error) {
      fail(`写入失败：${options.out}\n${error.message}`, 1);
    }
    console.log(`已写出 JSON 文件：${path.resolve(options.out)}`);
  } else if (!options.summary) {
    console.log(JSON.stringify(payload, null, 2));
  }

  return 0;
}

process.exitCode = main();
