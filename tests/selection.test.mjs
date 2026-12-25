// 选课页表格解析、去重与类别汇总的单元测试（node:test + node:assert/strict，零依赖）。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { parseTsv, parseHtml, normalizeRecords, totalCredits, summarizeByCategory } from '../scripts/lib/selection.mjs';
import { describeBlock } from '../scripts/lib/schedule.mjs';

const tsv = readFileSync(new URL('../fixtures/selection.sample.tsv', import.meta.url), 'utf8');
const html = readFileSync(new URL('../fixtures/selection.sample.html', import.meta.url), 'utf8');

function byLessonId(a, b) {
  return String(a.lessonId).localeCompare(String(b.lessonId));
}

function view(record) {
  return {
    lessonId: record.lessonId,
    code: record.code,
    name: record.name,
    category: record.category,
    credits: record.credits,
    teacher: record.teacher,
    enrolled: record.enrolled,
    capacity: record.capacity,
    blocks: record.arrangements.map(describeBlock),
  };
}

test('parseTsv：跳过注释与表头，读取 7 条原始记录', () => {
  const records = parseTsv(tsv);
  assert.equal(records.length, 7);
  assert.deepEqual(
    records.map((record) => record.lessonId),
    ['L001', 'L002', 'L003', 'L004', 'L005', 'L006', 'L001'],
  );
  assert.equal(records[0].name, '财务会计');
  assert.equal(records[0].credits, 3);
  assert.equal(records[0].teacher, '示例教师甲');
});

test('normalizeRecords：7 条原始记录去重为 6 条，重复项为 L001', () => {
  const normalized = normalizeRecords(parseTsv(tsv));
  assert.deepEqual(normalized.stats, { raw: 7, unique: 6, duplicates: 1 });
  assert.equal(normalized.records.length, 6);
  assert.equal(normalized.duplicates.length, 1);
  assert.equal(normalized.duplicates[0].key, 'id:L001');
  assert.equal(normalized.duplicates[0].dropped.lessonId, 'L001');
});

test('totalCredits：去重后合计 13 学分', () => {
  const normalized = normalizeRecords(parseTsv(tsv));
  assert.equal(totalCredits(normalized.records), 13);
});

test('parseHtml：解析出 6 条课程，忽略合计行和空行', () => {
  const records = parseHtml(html);
  assert.equal(records.length, 6);
  assert.deepEqual(
    records.map((record) => record.lessonId),
    ['L001', 'L002', 'L003', 'L004', 'L005', 'L006'],
  );
  assert.ok(records.every((record) => !String(record.name).includes('合计')));
});

test('parseHtml：lesson.id 链接提供去重 ID，多段安排用 <br> 分隔', () => {
  const record = parseHtml(html).find((item) => item.lessonId === 'L001');
  assert.equal(record.code, 'FIN201');
  assert.equal(record.arrangements.length, 2);
  assert.deepEqual(
    record.arrangements.map(describeBlock),
    ['周三第6-7节 第1-12周', '周五第8-9节 第1-12周'],
  );
});

test('HTML 与 TSV 解析结果在关键字段与时间块描述上完全一致', () => {
  const tsvRecords = normalizeRecords(parseTsv(tsv)).records.sort(byLessonId);
  const htmlRecords = normalizeRecords(parseHtml(html)).records.sort(byLessonId);
  assert.deepEqual(htmlRecords.map(view), tsvRecords.map(view));
});

test('overCapacity：心理学与生活 109/80 超容量，财务会计 35/90 不超', () => {
  const records = normalizeRecords(parseTsv(tsv)).records;
  const psychology = records.find((record) => record.name === '心理学与生活');
  const finance = records.find((record) => record.name === '财务会计');

  assert.equal(psychology.enrolled, 109);
  assert.equal(psychology.capacity, 80);
  assert.equal(psychology.overCapacity, true);
  assert.equal(finance.overCapacity, false);
});

test('summarizeByCategory：5 个类别分组，学分合计 13', () => {
  const records = normalizeRecords(parseTsv(tsv)).records;
  const groups = summarizeByCategory(records);

  assert.equal(groups.length, 5);
  const sum = groups.reduce((acc, group) => acc + group.credits, 0);
  assert.equal(Math.round(sum * 100) / 100, 13);
  assert.deepEqual(
    groups.find((group) => group.category === '专业方向模块'),
    { category: '专业方向模块', courses: 2, credits: 6 },
  );
});
