// 按培养计划模块计算学分缺口，并检查学分上限。
// 只做算术：收入、在修、已选的学分由调用方（页面或用户输入）提供，本文件不判断数据真假。

const EPS = 1e-9;

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function round(value) {
  return Math.round(value * 100) / 100;
}

/**
 * 计算每个模块的缺口。
 *
 * plan 形如：
 * {
 *   program: "培养计划名称",
 *   semester: "2026-2027-2",
 *   maxCredits: 30,
 *   selectedCredits: 17.5,
 *   modules: [{ id, name, required, earned, inProgress, selected, note? }]
 * }
 *
 * covered = earned + inProgress + selected；remaining = max(0, required - covered)。
 * 状态：fulfilled（已覆盖）/ partial（部分覆盖）/ missing（完全没有）。
 *
 * @param {object} plan
 * @returns {{modules:Array<object>, totals:object, gaps:Array<object>, warnings:string[]}}
 */
export function auditPlan(plan = {}) {
  const warnings = [];
  const modules = (plan.modules ?? []).map((module) => {
    const required = round(num(module.required));
    const earned = round(num(module.earned));
    const inProgress = round(num(module.inProgress));
    const selected = round(num(module.selected));
    const covered = round(earned + inProgress + selected);
    const remaining = round(Math.max(0, required - covered));
    const status = remaining <= EPS ? 'fulfilled' : covered <= EPS ? 'missing' : 'partial';
    const overBy = round(Math.max(0, covered - required));

    if (overBy > EPS) {
      warnings.push(`模块「${module.name ?? module.id}」已覆盖 ${covered} 学分，超出要求 ${required} 学分 ${overBy}`);
    }

    return {
      id: module.id ?? null,
      name: module.name ?? module.id ?? '（未命名模块）',
      required,
      earned,
      inProgress,
      selected,
      covered,
      remaining,
      status,
      overBy,
      note: module.note ?? '',
    };
  });

  const totals = modules.reduce(
    (acc, module) => {
      acc.required = round(acc.required + module.required);
      acc.earned = round(acc.earned + module.earned);
      acc.inProgress = round(acc.inProgress + module.inProgress);
      acc.selected = round(acc.selected + module.selected);
      acc.covered = round(acc.covered + module.covered);
      acc.remaining = round(acc.remaining + module.remaining);
      return acc;
    },
    { required: 0, earned: 0, inProgress: 0, selected: 0, covered: 0, remaining: 0 },
  );

  if (plan.selectedCredits != null && modules.length > 0) {
    const declared = round(num(plan.selectedCredits));
    if (Math.abs(declared - totals.selected) > 0.05) {
      warnings.push(
        `plan.selectedCredits=${declared} 与各模块 selected 合计 ${totals.selected} 不一致；请确认“已选学分”是否含在修课程。`,
      );
    }
  }
  if (plan.maxCredits != null && totals.covered > num(plan.maxCredits) + EPS) {
    warnings.push(
      `培养计划已覆盖学分 ${totals.covered} 超过 maxCredits=${num(plan.maxCredits)}；maxCredits 通常是每学期上限，不是毕业要求，请分别核对。`,
    );
  }

  return {
    program: plan.program ?? '',
    semester: plan.semester ?? '',
    maxCredits: plan.maxCredits != null ? round(num(plan.maxCredits)) : null,
    modules,
    totals,
    gaps: modules.filter((module) => module.remaining > EPS),
    warnings,
  };
}

/**
 * 检查“当前已选 + 新增”是否超过学分上限。
 *
 * @param {{maxCredits?:number, currentCredits?:number, addCredits?:number[]}} input
 * @returns {{currentCredits:number, addCredits:number, totalCredits:number,
 *   maxCredits:number|null, ok:boolean, overBy:number, remainingRoom:number|null}}
 */
export function checkCreditCap({ maxCredits, currentCredits, addCredits = [] } = {}) {
  const current = round(num(currentCredits));
  const add = round(addCredits.reduce((sum, value) => sum + num(value), 0));
  const total = round(current + add);
  const max = maxCredits == null || maxCredits === '' ? null : round(num(maxCredits));
  const ok = max == null ? true : total <= max + EPS;

  return {
    currentCredits: current,
    addCredits: add,
    totalCredits: total,
    maxCredits: max,
    ok,
    overBy: max == null ? 0 : round(Math.max(0, total - max)),
    remainingRoom: max == null ? null : round(Math.max(0, max - total)),
  };
}
