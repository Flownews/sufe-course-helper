// 学分缺口审计与学分上限检查的单元测试（node:test + node:assert/strict，零依赖）。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { auditPlan, checkCreditCap } from '../scripts/lib/credits.mjs';

const plan = JSON.parse(
  readFileSync(new URL('../fixtures/degree-plan.sample.json', import.meta.url), 'utf8'),
);

test('auditPlan：示例培养计划的模块缺口与状态', () => {
  const audit = auditPlan(plan);
  const byId = Object.fromEntries(audit.modules.map((module) => [module.id, module]));

  assert.equal(audit.program, '示例培养计划（仅用于演示脚本）');
  assert.equal(audit.semester, '2026-2027-2');
  assert.equal(audit.modules.length, 6);

  assert.deepEqual(
    [byId['gen-limit'].required, byId['gen-limit'].covered, byId['gen-limit'].remaining, byId['gen-limit'].status],
    [8, 0, 8, 'missing'],
  );
  assert.deepEqual(
    [byId.ideology.required, byId.ideology.covered, byId.ideology.remaining, byId.ideology.status],
    [15, 14, 1, 'partial'],
  );
  assert.deepEqual(
    [byId['gen-elective'].required, byId['gen-elective'].covered, byId['gen-elective'].remaining, byId['gen-elective'].status],
    [2, 2, 0, 'fulfilled'],
  );
  assert.deepEqual(
    [byId.art.required, byId.art.covered, byId.art.remaining, byId.art.status],
    [2, 0, 2, 'missing'],
  );
  assert.deepEqual(
    [byId['major-dir'].required, byId['major-dir'].covered, byId['major-dir'].remaining, byId['major-dir'].status],
    [15, 3, 12, 'partial'],
  );
  assert.deepEqual(
    [byId['major-base'].required, byId['major-base'].covered, byId['major-base'].remaining, byId['major-base'].status],
    [12.5, 0, 12.5, 'missing'],
  );
});

test('auditPlan：示例培养计划的合计与缺口列表', () => {
  const audit = auditPlan(plan);

  assert.deepEqual(audit.totals, {
    required: 54.5,
    earned: 12,
    inProgress: 2,
    selected: 5,
    covered: 19,
    remaining: 35.5,
  });
  assert.equal(audit.gaps.length, 5);
  assert.deepEqual(
    audit.gaps.map((module) => module.id).sort(),
    ['art', 'gen-limit', 'major-base', 'major-dir', 'ideology'].sort(),
  );
  assert.equal(audit.modules.find((module) => module.id === 'gen-elective').overBy, 0);
});

test('auditPlan：示例数据中 selectedCredits 与模块 selected 合计不一致时给出提醒', () => {
  const audit = auditPlan(plan);
  assert.ok(
    audit.warnings.some(
      (warning) => warning.includes('selectedCredits=17.5') && warning.includes('不一致'),
    ),
    `应提示 selectedCredits 不一致，实际 warnings=${JSON.stringify(audit.warnings)}`,
  );
});

test('checkCreditCap：已选 17.5 + 新增 3/2/2 = 24.5，未超上限', () => {
  const result = checkCreditCap({ maxCredits: 30, currentCredits: 17.5, addCredits: [3, 2, 2] });
  assert.deepEqual(result, {
    currentCredits: 17.5,
    addCredits: 7,
    totalCredits: 24.5,
    maxCredits: 30,
    ok: true,
    overBy: 0,
    remainingRoom: 5.5,
  });
});

test('checkCreditCap：新增 15 学分超出上限 2.5 学分', () => {
  const result = checkCreditCap({ maxCredits: 30, currentCredits: 17.5, addCredits: [15] });
  assert.equal(result.totalCredits, 32.5);
  assert.equal(result.ok, false);
  assert.equal(result.overBy, 2.5);
  assert.equal(result.remainingRoom, 0);
});

test('auditPlan：模块 covered 超过 required 时产生 warning 且缺口为 0', () => {
  const audit = auditPlan({
    program: '示例计划',
    modules: [{ id: 'over', name: '示例模块', required: 4, earned: 6, inProgress: 0, selected: 0 }],
  });
  const module = audit.modules[0];

  assert.equal(module.covered, 6);
  assert.equal(module.overBy, 2);
  assert.equal(module.remaining, 0);
  assert.equal(module.status, 'fulfilled');
  assert.equal(audit.totals.required, 4);
  assert.equal(audit.totals.remaining, 0);
  assert.equal(audit.warnings.length, 1);
  assert.match(audit.warnings[0], /示例模块/);
  assert.match(audit.warnings[0], /超出要求/);
});
