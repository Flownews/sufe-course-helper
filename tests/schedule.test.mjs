// 课程安排解析与时间冲突检查的单元测试（node:test + node:assert/strict，零依赖）。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { parseArrangement, blocksConflict, findConflicts } from '../scripts/lib/schedule.mjs';

const fixture = JSON.parse(
  readFileSync(new URL('../fixtures/schedule.sample.json', import.meta.url), 'utf8'),
);

function block(overrides = {}) {
  return {
    day: 3,
    periodStart: 3,
    periodEnd: 5,
    weekStart: 1,
    weekEnd: 16,
    parity: 'all',
    weeksAssumed: false,
    unparsed: false,
    raw: '示例时间块',
    ...overrides,
  };
}

test('parseArrangement：周四第3-5节{第1-10周} 解析为单段', () => {
  const blocks = parseArrangement('周四第3-5节{第1-10周}');
  assert.equal(blocks.length, 1);
  assert.deepEqual(blocks[0], {
    day: 4,
    periodStart: 3,
    periodEnd: 5,
    weekStart: 1,
    weekEnd: 10,
    parity: 'all',
    weeksAssumed: false,
    unparsed: false,
    raw: '周四第3-5节{第1-10周}',
  });
});

test('parseArrangement：分号分隔的两段课程安排解析为两个时间块', () => {
  const blocks = parseArrangement('周三第6-7节{1-12周};星期五第8-9节(1-12周)');
  assert.equal(blocks.length, 2);
  assert.deepEqual(
    blocks.map((item) => item.day),
    [3, 5],
  );
  assert.deepEqual(
    blocks.map((item) => [item.periodStart, item.periodEnd, item.weekStart, item.weekEnd]),
    [
      [6, 7, 1, 12],
      [8, 9, 1, 12],
    ],
  );
});

test('parseArrangement：单周标记解析为 parity=odd', () => {
  const blocks = parseArrangement('周一第1-2节{1-16周}(单周)');
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].parity, 'odd');
  assert.deepEqual([blocks[0].periodStart, blocks[0].periodEnd], [1, 2]);
  assert.deepEqual([blocks[0].weekStart, blocks[0].weekEnd], [1, 16]);
});

test('parseArrangement：单个节次（周二第11节）按同一节处理且周次缺省', () => {
  const blocks = parseArrangement('周二第11节');
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].day, 2);
  assert.equal(blocks[0].periodStart, 11);
  assert.equal(blocks[0].periodEnd, 11);
  assert.equal(blocks[0].weeksAssumed, true);
  assert.equal(blocks[0].unparsed, false);
});

test('parseArrangement：缺节次时标记 unparsed，但保留周次范围', () => {
  const blocks = parseArrangement('周一 1-16周');
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].periodStart, null);
  assert.equal(blocks[0].unparsed, true);
  assert.equal(blocks[0].weeksAssumed, false);
  assert.equal(blocks[0].weekStart, 1);
  assert.equal(blocks[0].weekEnd, 16);
});

test('blocksConflict：边界相接的节次范围（3-5 与 5-6）冲突于第5节', () => {
  const overlap = blocksConflict(
    block({ periodStart: 3, periodEnd: 5 }),
    block({ periodStart: 5, periodEnd: 6 }),
  );
  assert.deepEqual(overlap, {
    day: 3,
    periodStart: 5,
    periodEnd: 5,
    weekStart: 1,
    weekEnd: 16,
    parity: 'all',
  });
});

test('blocksConflict：相邻但不重叠的节次（3-5 与 6-7）不冲突', () => {
  assert.equal(
    blocksConflict(block({ periodStart: 3, periodEnd: 5 }), block({ periodStart: 6, periodEnd: 7 })),
    null,
  );
});

test('blocksConflict：周次交集（1-10 周与 9-16 周）冲突于第9-10周', () => {
  const overlap = blocksConflict(
    block({ weekStart: 1, weekEnd: 10 }),
    block({ weekStart: 9, weekEnd: 16 }),
  );
  assert.equal(overlap.weekStart, 9);
  assert.equal(overlap.weekEnd, 10);
});

test('blocksConflict：单周与双周不冲突', () => {
  assert.equal(blocksConflict(block({ parity: 'odd' }), block({ parity: 'even' })), null);
});

test('blocksConflict：任一时间块未解析出节次时不判定冲突', () => {
  assert.equal(blocksConflict(block({ unparsed: true }), block()), null);
});

test('findConflicts：示例课表恰好 4 处冲突，且候选课程集合符合预期', () => {
  const result = findConflicts(fixture.selected, fixture.candidates);

  assert.equal(result.unknowns.length, 0);
  assert.equal(result.checked.baseCourses, 4);
  assert.equal(result.checked.candidateCourses, 6);
  assert.equal(result.conflicts.length, 4);

  const candidateNames = result.conflicts.map((item) => item.candidateName).sort();
  assert.deepEqual(candidateNames, ['心理学与生活', '思辨与创新', '财务会计', '西方美术史'].sort());
  assert.deepEqual(new Set(candidateNames), new Set(['财务会计', '思辨与创新', '西方美术史', '心理学与生活']));
});

test('findConflicts：4 处冲突的节次与周次细节符合示例数据', () => {
  const conflicts = findConflicts(fixture.selected, fixture.candidates).conflicts;
  const byCandidate = new Map(conflicts.map((item) => [item.candidateId, item]));

  assert.deepEqual(
    [byCandidate.get('C1').baseId, byCandidate.get('C1').periodStart, byCandidate.get('C1').periodEnd, byCandidate.get('C1').weekStart, byCandidate.get('C1').weekEnd],
    ['S4', 7, 7, 1, 12],
  );
  assert.deepEqual(
    [byCandidate.get('C3').baseId, byCandidate.get('C3').periodStart, byCandidate.get('C3').periodEnd, byCandidate.get('C3').weekStart, byCandidate.get('C3').weekEnd],
    ['S1', 3, 4, 1, 16],
  );
  assert.deepEqual(
    [byCandidate.get('C4').baseId, byCandidate.get('C4').periodStart, byCandidate.get('C4').periodEnd, byCandidate.get('C4').weekStart, byCandidate.get('C4').weekEnd],
    ['S2', 5, 5, 1, 10],
  );
  assert.deepEqual(
    [byCandidate.get('C5').baseId, byCandidate.get('C5').periodStart, byCandidate.get('C5').periodEnd, byCandidate.get('C5').weekStart, byCandidate.get('C5').weekEnd],
    ['S3', 12, 13, 1, 10],
  );
});

test('findConflicts：未解析出节次的课程进入 unknowns，且不参与冲突判定', () => {
  const result = findConflicts(
    [{ id: 'B1', name: '基线示例课程', arrangements: '周一 1-16周' }],
    [{ id: 'C9', name: '候选示例课程', arrangements: '周二第1-2节{1-16周}' }],
  );
  assert.equal(result.conflicts.length, 0);
  assert.equal(result.unknowns.length, 1);
  assert.equal(result.unknowns[0].id, 'B1');
  assert.equal(result.checked.baseBlocks, 0);
});
