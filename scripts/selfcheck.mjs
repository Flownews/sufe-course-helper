// 环境自检：Node 版本、必需文件、fixtures 冒烟解析。全部通过才退出 0。
// 零依赖、不联网；只读仓库内的本地文件，不读取登录态。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parseTsv,
  parseHtml,
  normalizeRecords,
  totalCredits,
} from './lib/selection.mjs';
import { findConflicts } from './lib/schedule.mjs';
import { auditPlan } from './lib/credits.mjs';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));

const USAGE = `用法：
  node scripts/selfcheck.mjs

无需参数：检查 Node 主版本 >= 20、必需文件是否齐全，并用 fixtures 做一次冒烟解析。
退出码：0 全部通过；1 存在 FAIL；2 参数错误。`;

const REQUIRED_FILES = Object.freeze([
  'SKILL.md',
  'README.md',
  'package.json',
  'scripts/lib/schedule.mjs',
  'scripts/lib/credits.mjs',
  'scripts/lib/selection.mjs',
  'fixtures/selection.sample.tsv',
  'fixtures/selection.sample.html',
  'fixtures/schedule.sample.json',
  'fixtures/degree-plan.sample.json',
]);

const EXPECTED = Object.freeze({
  tsvCourses: 6,
  tsvCredits: 13,
  htmlCourses: 6,
  conflicts: 4,
  planModules: 6,
  planRemaining: 35.5,
});

function fail(message, code) {
  console.error(message);
  process.exit(code);
}

// 冒烟检查里任何不符都抛错，由 record() 统一转成 FAIL 行。
function expect(condition, message) {
  if (!condition) throw new Error(message);
}

function readText(relativePath) {
  const absolutePath = path.join(ROOT, relativePath);
  try {
    return fs.readFileSync(absolutePath, 'utf8').replace(/^\uFEFF/, '');
  } catch (error) {
    throw new Error(`读取 ${relativePath} 失败：${error.message}`);
  }
}

function readJson(relativePath) {
  const text = readText(relativePath);
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`解析 ${relativePath} 失败：${error.message}`);
  }
}

// 与 check-conflicts.mjs 一致：兼容 lessonId/code 作为课程标识。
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

function fmtNumber(value) {
  return String(Math.round(Number(value) * 100) / 100);
}

function checkNodeVersion() {
  const major = Number(process.versions.node.split('.')[0]);
  expect(major >= 20, `当前 Node ${process.versions.node}，需要主版本 >= 20`);
  return `当前 v${process.versions.node}`;
}

function checkRequiredFiles() {
  const missing = REQUIRED_FILES.filter(
    (relativePath) => !fs.existsSync(path.join(ROOT, relativePath)),
  );
  expect(
    missing.length === 0,
    `缺少 ${missing.length} 个文件：${missing.join('、')}`,
  );
  return `共 ${REQUIRED_FILES.length} 个文件齐全`;
}

function checkSelectionTsv() {
  const parsed = parseTsv(readText('fixtures/selection.sample.tsv'));
  const normalized = normalizeRecords(parsed);
  const credits = totalCredits(normalized.records);

  expect(
    normalized.records.length === EXPECTED.tsvCourses,
    `去重后应为 ${EXPECTED.tsvCourses} 门，实际 ${normalized.records.length} 门`,
  );
  expect(
    Math.abs(credits - EXPECTED.tsvCredits) < 1e-9,
    `学分应为 ${EXPECTED.tsvCredits}，实际 ${credits}`,
  );

  return `原始 ${parsed.length} 条 → 去重后 ${normalized.records.length} 门 / ${fmtNumber(credits)} 学分（重复 ${normalized.duplicates.length} 条）`;
}

function checkSelectionHtml() {
  const parsed = parseHtml(readText('fixtures/selection.sample.html'));
  const normalized = normalizeRecords(parsed);

  expect(
    normalized.records.length === EXPECTED.htmlCourses,
    `去重后应为 ${EXPECTED.htmlCourses} 条，实际 ${normalized.records.length} 条`,
  );

  return `原始 ${parsed.length} 条 → 去重后 ${normalized.records.length} 条`;
}

function checkSchedule() {
  const data = readJson('fixtures/schedule.sample.json');
  expect(
    data && typeof data === 'object' && Array.isArray(data.selected) && Array.isArray(data.candidates),
    'fixtures/schedule.sample.json 需要包含 selected 与 candidates 两个数组',
  );

  const result = findConflicts(
    normalizeCourses(data.selected),
    normalizeCourses(data.candidates),
  );

  expect(
    result.conflicts.length === EXPECTED.conflicts,
    `期望 ${EXPECTED.conflicts} 处冲突，实际 ${result.conflicts.length} 处`,
  );

  return `${result.conflicts.length} 处冲突（基线 ${result.checked.baseCourses} 门 / 候选 ${result.checked.candidateCourses} 门）`;
}

function checkDegreePlan() {
  const audit = auditPlan(readJson('fixtures/degree-plan.sample.json'));

  expect(
    audit.modules.length === EXPECTED.planModules,
    `期望 ${EXPECTED.planModules} 个模块，实际 ${audit.modules.length} 个`,
  );
  expect(
    Math.abs(audit.totals.remaining - EXPECTED.planRemaining) < 1e-9,
    `期望仍缺 ${EXPECTED.planRemaining} 学分，实际 ${audit.totals.remaining} 学分`,
  );

  return `${audit.modules.length} 个模块，仍缺 ${fmtNumber(audit.totals.remaining)} 学分`;
}

function main() {
  const argv = process.argv.slice(2);
  if (argv.includes('-h') || argv.includes('--help')) {
    console.log(USAGE);
    return 0;
  }
  if (argv.length > 0) {
    fail(`selfcheck 不接受参数（多余：${argv.join(' ')}）。\n\n${USAGE}`, 2);
  }

  const checks = [
    ['Node 主版本 >= 20', checkNodeVersion],
    ['必需文件存在', checkRequiredFiles],
    ['selection TSV 冒烟解析', checkSelectionTsv],
    ['selection HTML 冒烟解析', checkSelectionHtml],
    ['schedule 冲突冒烟检查', checkSchedule],
    ['degree-plan 学分冒烟审计', checkDegreePlan],
  ];

  const results = [];
  for (const [name, check] of checks) {
    try {
      results.push({ name, ok: true, detail: check() });
    } catch (error) {
      results.push({ name, ok: false, detail: error.message });
    }
  }

  console.log('上财选课助手 v0.3 环境自检');
  console.log(`Node: v${process.versions.node}`);
  console.log(`仓库：${ROOT}`);
  console.log('');

  for (const result of results) {
    console.log(`[${result.ok ? 'PASS' : 'FAIL'}] ${result.name}：${result.detail}`);
  }

  const failed = results.filter((result) => !result.ok);
  console.log('');
  if (failed.length === 0) {
    console.log(`全部 ${results.length} 项检查通过。`);
    return 0;
  }

  console.log(`有 ${failed.length} 项检查未通过（共 ${results.length} 项），请修复后重试。`);
  return 1;
}

process.exitCode = main();
