// 按培养计划模块审计学分缺口，并检查“已选 + 新增”是否超出学分上限。
// 零依赖、不联网；只读本地 JSON，不读取登录态，不代选课。

import fs from 'node:fs';
import { auditPlan, checkCreditCap } from './lib/credits.mjs';

const USAGE = `用法：
  node scripts/audit-credits.mjs <plan.json> [--add 3,2,2] [--json]

  <plan.json>  培养计划 JSON（modules 数组；可选 program/semester/maxCredits/selectedCredits）
  --add        本批新增课程的学分，逗号分隔，例如 --add 3,2,2
  --json       输出 auditPlan 的原始 JSON 结构
  -h, --help   显示本帮助

退出码：0 成功；1 文件读取/解析失败；2 参数错误。`;

const STATUS_TEXT = Object.freeze({
  fulfilled: '已覆盖',
  partial: '部分',
  missing: '未开始',
});

function fail(message, code) {
  console.error(message);
  process.exit(code);
}

function parseArgs(argv) {
  const options = { file: null, addRaw: null, json: false, help: false };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      options.help = true;
    } else if (arg === '--json') {
      options.json = true;
    } else if (arg === '--add') {
      if (options.addRaw != null) fail(`--add 只能提供一次。\n\n${USAGE}`, 2);
      const value = argv[i + 1];
      if (!value || value.startsWith('-')) {
        fail(`--add 需要紧跟逗号分隔的学分，例如 --add 3,2,2。\n\n${USAGE}`, 2);
      }
      options.addRaw = value;
      i += 1;
    } else if (arg.startsWith('-')) {
      fail(`未知参数：${arg}\n\n${USAGE}`, 2);
    } else if (options.file) {
      fail(`只能指定一个培养计划文件（多余参数：${arg}）。\n\n${USAGE}`, 2);
    } else {
      options.file = arg;
    }
  }

  return options;
}

function parseAddCredits(text) {
  const parts = String(text)
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length === 0) fail('--add 需要至少一个数字，例如 --add 3,2,2。', 2);

  return parts.map((part) => {
    const value = Number(part);
    if (!Number.isFinite(value) || value < 0) {
      fail(`--add 里的“${part}”不是有效的非负数字。`, 2);
    }
    return value;
  });
}

function fmtNumber(value) {
  return String(Math.round(Number(value) * 100) / 100);
}

function escapeCell(text) {
  return String(text ?? '').replace(/\|/g, '\\|');
}

function renderMarkdown(file, plan, audit, addCredits) {
  const lines = [
    `## 学分缺口检查`,
    '',
    `- 来源文件：\`${file}\``,
  ];
  if (audit.program || audit.semester) {
    lines.push(`- 培养计划：${audit.program || '（未命名）'}${audit.semester ? `，${audit.semester}` : ''}`);
  }
  lines.push(
    '',
    '| 模块 | 要求 | 已获 | 在修 | 已选 | 缺口 | 状态 |',
    '| --- | ---: | ---: | ---: | ---: | ---: | --- |',
  );

  for (const module of audit.modules) {
    lines.push(
      `| ${escapeCell(module.name)} | ${fmtNumber(module.required)} | ${fmtNumber(module.earned)} | ${fmtNumber(module.inProgress)} | ${fmtNumber(module.selected)} | ${fmtNumber(module.remaining)} | ${STATUS_TEXT[module.status] ?? module.status} |`,
    );
  }
  lines.push(
    `| **合计** | **${fmtNumber(audit.totals.required)}** | **${fmtNumber(audit.totals.earned)}** | **${fmtNumber(audit.totals.inProgress)}** | **${fmtNumber(audit.totals.selected)}** | **${fmtNumber(audit.totals.remaining)}** | |`,
    '',
    `**汇总**：要求 ${fmtNumber(audit.totals.required)} 学分，已覆盖 ${fmtNumber(audit.totals.covered)} 学分，仍缺 ${fmtNumber(audit.totals.remaining)} 学分。`,
  );

  if (addCredits) {
    lines.push('', '### 学分上限', '');
    if (audit.maxCredits != null && plan.selectedCredits != null) {
      const cap = checkCreditCap({
        maxCredits: audit.maxCredits,
        currentCredits: plan.selectedCredits,
        addCredits,
      });
      const verdict = cap.ok
        ? `未超限${cap.remainingRoom != null ? `（还可选 ${fmtNumber(cap.remainingRoom)} 学分）` : ''}`
        : `超限 ${fmtNumber(cap.overBy)} 学分，请减少新增课程`;
      lines.push(
        `已选 ${fmtNumber(cap.currentCredits)} + 新增 ${fmtNumber(cap.addCredits)} = 合计 ${fmtNumber(cap.totalCredits)} / 上限 ${fmtNumber(cap.maxCredits)}，${verdict}。`,
      );
    } else {
      lines.push('培养计划未提供 maxCredits 或 selectedCredits，跳过学分上限检查。');
    }
  }

  if (audit.warnings.length > 0) {
    lines.push('', '### 提示', '');
    for (const warning of audit.warnings) lines.push(`- ${warning}`);
  }

  lines.push('', '### 优先补（按缺口从大到小）', '');
  const gaps = [...audit.gaps].sort((a, b) => b.remaining - a.remaining);
  if (gaps.length === 0) {
    lines.push('所有模块均已覆盖，没有学分缺口。');
  } else {
    gaps.forEach((module, index) => {
      lines.push(
        `${index + 1}. ${escapeCell(module.name)}：还缺 ${fmtNumber(module.remaining)} 学分（已覆盖 ${fmtNumber(module.covered)}/${fmtNumber(module.required)}）`,
      );
    });
  }

  return lines.join('\n');
}

function main() {
  const options = parseArgs(process.argv.slice(2));

  if (options.help) {
    console.log(USAGE);
    return 0;
  }
  if (!options.file) fail(`缺少培养计划文件。\n\n${USAGE}`, 2);

  const addCredits = options.addRaw == null ? null : parseAddCredits(options.addRaw);

  let text;
  try {
    text = fs.readFileSync(options.file, 'utf8').replace(/^\uFEFF/, '');
  } catch (error) {
    fail(`读取失败：${options.file}\n${error.message}`, 1);
  }

  let plan;
  try {
    plan = JSON.parse(text);
  } catch (error) {
    fail(`JSON 解析失败：${options.file}\n${error.message}`, 1);
  }

  if (!plan || typeof plan !== 'object' || !Array.isArray(plan.modules)) {
    fail(`培养计划格式错误：${options.file} 需要包含 modules 数组。`, 1);
  }

  const audit = auditPlan(plan);

  if (options.json) {
    console.log(JSON.stringify(audit, null, 2));
  } else {
    console.log(renderMarkdown(options.file, plan, audit, addCredits));
  }

  return 0;
}

process.exitCode = main();
