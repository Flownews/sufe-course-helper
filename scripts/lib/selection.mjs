// 解析选课页“可选课程”表格（TSV 文本或 HTML 片段），归一化、去重、按类别汇总。
// 只处理调用方已经拿到的表格文本；不访问网络、不读登录态、不点击任何按钮。

import { parseArrangement } from './schedule.mjs';

const COLUMN_RULES = [
  ['lessonId', [/课程序号/, /教学班序号/, /^序号$/]],
  ['code', [/课程代码/, /^代码$/]],
  ['name', [/课程名称/, /^课程名$/, /^课程$/]],
  ['category', [/课程类别/, /^类别$/]],
  ['credits', [/^学分$/]],
  ['teacher', [/教师/, /老师/]],
  ['language', [/授课语言/]],
  ['enrolledCapacity', [/已选/]],
  ['arrangements', [/课程安排/, /上课时间/, /时间地点/]],
  ['campus', [/校区/]],
];

// 没有表头时的默认列序（对应 EAMS 选课表格的可见列，周课时列被跳过）。
const DEFAULT_COLUMNS = { lessonId: 0, code: 1, name: 2, category: 3, credits: 4, teacher: 5, language: 7, enrolledCapacity: 8, arrangements: 9, campus: 10 };

function tidy(text) {
  return String(text ?? '')
    .replace(/\u3000/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function decodeEntities(text) {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)));
}

function cellText(html) {
  return tidy(decodeEntities(html.replace(/<br\s*\/?>/gi, '; ').replace(/<[^>]+>/g, ' ')));
}

function mapHeader(cells) {
  const map = {};
  const used = new Set();
  for (const [field, patterns] of COLUMN_RULES) {
    for (let i = 0; i < cells.length; i += 1) {
      if (used.has(i)) continue;
      const text = tidy(cells[i]);
      if (!text) continue;
      if (patterns.some((pattern) => pattern.test(text))) {
        map[field] = i;
        used.add(i);
        break;
      }
    }
  }
  return map;
}

function looksLikeHeader(cells) {
  const text = cells.join(' ');
  return /课程名称/.test(text) && /学分/.test(text);
}

function toNumber(text) {
  const match = String(text ?? '').match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
}

function buildRecord(cells, columns, rowHtml = '') {
  const pick = (field) => (columns[field] == null ? '' : tidy(cells[columns[field]]));

  const hrefId = /lesson[._]?id=([A-Za-z0-9_-]+)/i.exec(rowHtml)?.[1] ?? null;
  const cellSeq = pick('lessonId');
  const lessonId = hrefId ?? (/^\d+$/.test(cellSeq) ? null : cellSeq || null);

  const capacityText = pick('enrolledCapacity');
  const capacityMatch = capacityText.match(/(\d+)\s*\/\s*(\d+)/);
  const enrolled = capacityMatch ? Number(capacityMatch[1]) : toNumber(capacityText);
  const capacity = capacityMatch ? Number(capacityMatch[2]) : null;

  const arrangementText = pick('arrangements');
  const arrangements = parseArrangement(arrangementText);

  return {
    lessonId,
    seq: cellSeq || null,
    code: pick('code') || null,
    name: pick('name'),
    category: pick('category') || null,
    credits: toNumber(pick('credits')),
    teacher: pick('teacher') || null,
    language: pick('language') || null,
    enrolled,
    capacity,
    overCapacity: capacity != null && enrolled != null ? enrolled > capacity : null,
    campus: pick('campus') || null,
    arrangementText,
    arrangements,
    unparsedArrangement: arrangements.length > 0 && arrangements.some((block) => block.unparsed),
  };
}

function isDataRow(cells) {
  if (cells.length < 3 || !cells.some((cell) => cell !== '')) return false;
  if (/^(合计|总计|小计|当前页|共\s*\d+\s*条)/.test(cells[0])) return false;
  if (/合计[:：]/.test(cells.join(' '))) return false;
  return true;
}

function rowsToRecords(rows) {
  const records = [];
  let columns = DEFAULT_COLUMNS;
  let headerChecked = false;

  for (const row of rows) {
    const cells = row.cells.map((cell) => tidy(cell));
    if (!headerChecked) {
      headerChecked = true;
      if (looksLikeHeader(cells)) {
        columns = mapHeader(cells);
        continue;
      }
    }
    if (!isDataRow(cells)) continue;
    records.push(buildRecord(cells, columns, row.html));
  }

  return records;
}

/**
 * 解析制表符分隔的表格文本（表头可省略）。
 * @param {string} text
 * @returns {Array<object>}
 */
export function parseTsv(text) {
  const lines = String(text ?? '')
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.trim() !== '' && !line.trim().startsWith('#'));

  const rows = lines.map((line) => ({ cells: line.split('\t'), html: '' }));
  return rowsToRecords(rows);
}

/**
 * 解析选课页 HTML 片段中的 <tr>/<td>（表头可省略）。
 * @param {string} html
 * @returns {Array<object>}
 */
export function parseHtml(html) {
  const clean = String(html ?? '')
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[\s\S]*?<\/style>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');

  const rows = [];
  const rowRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let rowMatch;
  while ((rowMatch = rowRe.exec(clean)) !== null) {
    const rowHtml = rowMatch[1];
    const cells = [];
    const cellRe = /<t([hd])\b[^>]*>([\s\S]*?)<\/t\1>/gi;
    let cellMatch;
    while ((cellMatch = cellRe.exec(rowHtml)) !== null) {
      cells.push(cellText(cellMatch[2]));
    }
    rows.push({ cells, html: rowHtml });
  }
  if (rows.length === 0) return [];

  return rowsToRecords(rows);
}

function dedupeKey(record) {
  if (record.lessonId) return `id:${record.lessonId}`;
  return ['k', record.code ?? '', record.name, record.teacher ?? '', record.arrangementText].join('|');
}

/**
 * 去重（同一条教学任务可能因分页在相邻页重复）。
 * @param {Array<object>} records
 * @returns {{records:Array<object>, duplicates:Array<object>, stats:object}}
 */
export function normalizeRecords(records = []) {
  const seen = new Map();
  const unique = [];
  const duplicates = [];

  for (const record of records) {
    const key = dedupeKey(record);
    if (seen.has(key)) {
      duplicates.push({ key, kept: seen.get(key), dropped: record });
      continue;
    }
    seen.set(key, record);
    unique.push(record);
  }

  return {
    records: unique,
    duplicates,
    stats: { raw: records.length, unique: unique.length, duplicates: duplicates.length },
  };
}

export function totalCredits(records = []) {
  const sum = records.reduce((acc, record) => acc + (Number(record.credits) || 0), 0);
  return Math.round(sum * 100) / 100;
}

/**
 * 按“课程类别”分组汇总，便于确认是否翻完了所有类别。
 * @param {Array<object>} records
 */
export function summarizeByCategory(records = []) {
  const groups = new Map();
  for (const record of records) {
    const category = record.category || '（未标类别）';
    const group = groups.get(category) ?? { category, courses: 0, credits: 0 };
    group.courses += 1;
    group.credits = Math.round((group.credits + (Number(record.credits) || 0)) * 100) / 100;
    groups.set(category, group);
  }
  return [...groups.values()].sort((a, b) => a.category.localeCompare(b.category, 'zh-Hans-CN'));
}
