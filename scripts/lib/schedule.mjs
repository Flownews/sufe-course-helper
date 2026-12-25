// 解析 EAMS “课程安排”文本，并做时间冲突检查。
// 设计约束：纯函数、零依赖、不联网、不读登录态；只处理调用方传入的文本/对象。

const DAY_CHARS = new Map([
  ['一', 1],
  ['二', 2],
  ['三', 3],
  ['四', 4],
  ['五', 5],
  ['六', 6],
  ['日', 7],
  ['天', 7],
  ['1', 1],
  ['2', 2],
  ['3', 3],
  ['4', 4],
  ['5', 5],
  ['6', 6],
  ['7', 7],
]);

export const DEFAULT_WEEKS = Object.freeze({ start: 1, end: 20 });
export const PARITY = Object.freeze({ ALL: 'all', ODD: 'odd', EVEN: 'even' });
export const DAY_NAMES = Object.freeze(['', '周一', '周二', '周三', '周四', '周五', '周六', '周日']);

function tidy(text) {
  return String(text ?? '')
    .replace(/\u3000/g, ' ')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * 把一段“课程安排”文本解析成若干时间块。
 *
 * 支持的写法（可混合，用 ; ； , ， | 或空格分隔）：
 *   周一第3-4节{1-16周}
 *   星期四第5-6节(第1-16周)
 *   周三第6-7节{1-12周}(单周)
 *   周二第11节 1-8周
 * 只有带“节”的节次会被识别；没写周次时按整学期保守处理并标记 weeksAssumed。
 *
 * @param {string} input
 * @returns {Array<{day:number, periodStart:number|null, periodEnd:number|null,
 *   weekStart:number, weekEnd:number, parity:string, weeksAssumed:boolean,
 *   unparsed:boolean, raw:string}>}
 */
export function parseArrangement(input) {
  const text = tidy(input);
  if (!text) return [];

  const marks = [];
  const dayRe = /(?:星期|周|礼拜)\s*([一二三四五六日天1-7])/g;
  let match;
  while ((match = dayRe.exec(text)) !== null) {
    marks.push({ index: match.index, day: DAY_CHARS.get(match[1]) });
  }
  if (marks.length === 0) return [];

  return marks.map((mark, i) => {
    const end = i + 1 < marks.length ? marks[i + 1].index : text.length;
    const segment = text.slice(mark.index, end).replace(/[;；,，|]+$/g, '').trim();

    // 节次必须带“节”，否则 “1-16周” 会被误判成节次。
    const periodicRange = segment.match(/第?\s*(\d{1,2})\s*[-–—~～至]\s*(\d{1,2})\s*节/);
    const periodicSingle = periodicRange ? null : segment.match(/第\s*(\d{1,2})\s*节/);

    let periodStart = null;
    let periodEnd = null;
    if (periodicRange) {
      periodStart = Number(periodicRange[1]);
      periodEnd = Number(periodicRange[2]);
    } else if (periodicSingle) {
      periodStart = Number(periodicSingle[1]);
      periodEnd = periodStart;
    }

    const weekRange = segment.match(/第?\s*(\d{1,2})\s*[-–—~～至]\s*(\d{1,2})\s*周/);
    const weekSingle = weekRange ? null : segment.match(/第?\s*(\d{1,2})\s*周/);

    let weekStart;
    let weekEnd;
    let weeksAssumed = false;
    if (weekRange) {
      weekStart = Number(weekRange[1]);
      weekEnd = Number(weekRange[2]);
    } else if (weekSingle) {
      weekStart = Number(weekSingle[1]);
      weekEnd = weekStart;
    } else {
      weekStart = DEFAULT_WEEKS.start;
      weekEnd = DEFAULT_WEEKS.end;
      weeksAssumed = true;
    }

    let parity = PARITY.ALL;
    if (/单周|单数周|（单）|\(单\)/.test(segment)) parity = PARITY.ODD;
    else if (/双周|双数周|（双）|\(双\)/.test(segment)) parity = PARITY.EVEN;

    if (periodStart !== null && periodEnd < periodStart) {
      [periodStart, periodEnd] = [periodEnd, periodStart];
    }
    if (weekEnd < weekStart) {
      [weekStart, weekEnd] = [weekEnd, weekStart];
    }

    return {
      day: mark.day,
      periodStart,
      periodEnd,
      weekStart,
      weekEnd,
      parity,
      weeksAssumed,
      unparsed: periodStart === null,
      raw: segment,
    };
  });
}

/** 取课程对象里的“课程安排”原文；兼容字符串、数组和单个时间块对象。 */
export function arrangementText(course) {
  const value = course?.arrangements ?? course?.arrangement ?? course?.time ?? '';
  if (Array.isArray(value)) {
    return value
      .map((item) => (typeof item === 'string' ? item : item?.raw ?? ''))
      .filter(Boolean)
      .join(';');
  }
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') return String(value.raw ?? '');
  return '';
}

/** 把课程对象归一成时间块数组。 */
export function blocksOf(course) {
  const value = course?.arrangements;
  if (Array.isArray(value) && value.length > 0 && value.every((b) => b && typeof b === 'object' && 'day' in b)) {
    return value.map((b) => ({ ...b, unparsed: b.periodStart == null }));
  }
  const parsed = parseArrangement(arrangementText(course));
  if (parsed.length > 0) return parsed;
  if (value && typeof value === 'object' && 'day' in value) {
    return [{ ...value, unparsed: value.periodStart == null }];
  }
  return [];
}

/**
 * 两个时间块是否冲突：同一天 + 节次有交集 + 周次有交集 + 单双周兼容。
 * @returns {null | {day:number, periodStart:number, periodEnd:number, weekStart:number, weekEnd:number, parity:string}}
 */
export function blocksConflict(a, b) {
  if (!a || !b || a.unparsed || b.unparsed) return null;
  if (a.day !== b.day) return null;

  const periodStart = Math.max(a.periodStart, b.periodStart);
  const periodEnd = Math.min(a.periodEnd, b.periodEnd);
  if (periodStart > periodEnd) return null;

  const weekStart = Math.max(a.weekStart, b.weekStart);
  const weekEnd = Math.min(a.weekEnd, b.weekEnd);
  if (weekStart > weekEnd) return null;

  if (a.parity !== PARITY.ALL && b.parity !== PARITY.ALL && a.parity !== b.parity) return null;

  const parity = a.parity === PARITY.ALL ? b.parity : a.parity;

  return { day: a.day, periodStart, periodEnd, weekStart, weekEnd, parity };
}

/**
 * 检查候选课程与基线（已选/在修）课程的时间冲突。
 * 基线内部、候选内部的冲突不在这里计算，只算跨集合冲突。
 *
 * @param {Array<object>} baseCourses 基线课程，元素形如 {id, name, arrangements}
 * @param {Array<object>} candidateCourses 候选课程，字段同上
 * @returns {{conflicts: Array<object>, unknowns: Array<object>, checked: object}}
 */
export function findConflicts(baseCourses = [], candidateCourses = []) {
  const conflicts = [];
  const unknowns = [];

  for (const course of [...baseCourses, ...candidateCourses]) {
    for (const block of blocksOf(course)) {
      if (block.unparsed) {
        unknowns.push({ id: course.id ?? null, name: course.name ?? '', raw: block.raw });
      }
    }
  }

  for (const candidate of candidateCourses) {
    const candidateBlocks = blocksOf(candidate).filter((b) => !b.unparsed);
    if (candidateBlocks.length === 0) continue;
    for (const base of baseCourses) {
      const baseBlocks = blocksOf(base).filter((b) => !b.unparsed);
      for (const candidateBlock of candidateBlocks) {
        for (const baseBlock of baseBlocks) {
          const overlap = blocksConflict(baseBlock, candidateBlock);
          if (!overlap) continue;
          conflicts.push({
            candidateId: candidate.id ?? null,
            candidateName: candidate.name ?? '',
            candidateRaw: candidateBlock.raw,
            baseId: base.id ?? null,
            baseName: base.name ?? '',
            baseRaw: baseBlock.raw,
            day: overlap.day,
            periodStart: overlap.periodStart,
            periodEnd: overlap.periodEnd,
            weekStart: overlap.weekStart,
            weekEnd: overlap.weekEnd,
            parity: overlap.parity,
          });
        }
      }
    }
  }

  return {
    conflicts,
    unknowns,
    checked: {
      baseCourses: baseCourses.length,
      candidateCourses: candidateCourses.length,
      baseBlocks: baseCourses.reduce((n, c) => n + blocksOf(c).filter((b) => !b.unparsed).length, 0),
      candidateBlocks: candidateCourses.reduce((n, c) => n + blocksOf(c).filter((b) => !b.unparsed).length, 0),
    },
  };
}

/** 把时间块渲染成一句可读文本，用于表格输出。 */
export function describeBlock(block) {
  if (!block) return '';
  const day = DAY_NAMES[block.day] ?? `周${block.day}`;
  const periods =
    block.periodStart === block.periodEnd
      ? `第${block.periodStart}节`
      : `第${block.periodStart}-${block.periodEnd}节`;
  let weeks;
  if (block.weeksAssumed) weeks = '周次未写（按整学期保守判断）';
  else if (block.weekStart === block.weekEnd) weeks = `第${block.weekStart}周`;
  else weeks = `第${block.weekStart}-${block.weekEnd}周`;
  const parity =
    block.parity === PARITY.ODD ? '（单周）' : block.parity === PARITY.EVEN ? '（双周）' : '';
  return `${day}${periods}${parity} ${weeks}`;
}

/** 课程的时间块文本，多段用 / 连接。 */
export function describeCourse(course) {
  const blocks = blocksOf(course);
  if (blocks.length === 0) return '未提供课程安排';
  return blocks.map(describeBlock).join(' / ');
}
