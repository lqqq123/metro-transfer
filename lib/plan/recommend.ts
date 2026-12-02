import { PREFERENCE_WEIGHTS, TIE_THRESHOLD } from '@/lib/config/cities';
import type { Plan, PlanConstraints, Preference, Recommendation } from '@/lib/types';

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * 可解释的加权打分：先把时间/费用分别除以「可行方案中的最优值」做归一化，
 * 再按偏好权重加权求和，得分越低越优。
 */
export function scorePlans(plans: Plan[], preference: Preference): Plan[] {
  const feasible = plans.filter((p) => p.feasible);
  if (feasible.length === 0) return plans;

  const bestTime = Math.max(1, Math.min(...feasible.map((p) => p.totalTimeMin)));
  const bestCost = Math.max(0.1, Math.min(...feasible.map((p) => p.totalCost)));
  const weights = PREFERENCE_WEIGHTS[preference];

  return plans.map((p) => {
    if (!p.feasible) return { ...p, score: Number.POSITIVE_INFINITY };
    const timeRatio = p.totalTimeMin / bestTime;
    const costRatio = p.totalCost / bestCost;
    // 步行体验惩罚：每公里步行折算 0.1 个权重分，避免"最便宜但要走很久"的方案被误判为最优
    const walkPenalty = p.walkingM / 1000 / 10;
    return {
      ...p,
      score: round1((weights.time * timeRatio + weights.money * costRatio + walkPenalty) * 1000) / 1000,
    };
  });
}

/**
 * 按用户约束过滤方案。若全部被过滤掉，则回退为「可行的全部方案」，
 * 并通过 notice 告知用户条件过严。
 */
export function applyConstraints(
  plans: Plan[],
  c: PlanConstraints,
): { plans: Plan[]; relaxed: string | null } {
  const feasible = plans.filter((p) => p.feasible);
  if (feasible.length === 0) return { plans, relaxed: null };

  const matched = feasible.filter((p) => {
    if (c.taxiStrategy === 'none' && p.kind !== 'walk') return false;
    if (c.taxiStrategy === 'one' && p.kind === 'taxi') return false;
    if (c.maxTransfers < 99 && p.transferCount > c.maxTransfers) return false;
    if (c.maxWalkM > 0 && p.walkToStationM + p.metro.walkingM > c.maxWalkM) return false;
    if (c.maxBudget != null && c.maxBudget > 0 && p.totalCost > c.maxBudget) return false;
    return true;
  });

  if (matched.length === 0) {
    return {
      plans: feasible,
      relaxed: '没有完全符合你条件的方案，已放宽条件展示全部可行方案，供你参考取舍。',
    };
  }
  // 不可行方案保留在列表里做说明，但放在后面
  const infeasible = plans.filter((p) => !p.feasible);
  return { plans: [...matched, ...infeasible], relaxed: null };
}

/** 给方案打角标：用时最短 / 金额最少 / 综合最优 */
export function assignBadges(plans: Plan[]): Plan[] {
  const feasible = plans.filter((p) => p.feasible);
  if (feasible.length === 0) return plans.map((p) => ({ ...p, badges: [] }));

  const fastest = feasible.reduce((a, b) => (b.totalTimeMin < a.totalTimeMin ? b : a));
  const cheapest = feasible.reduce((a, b) => (b.totalCost < a.totalCost ? b : a));
  const best = feasible.reduce((a, b) => (b.score < a.score ? b : a));

  return plans.map((p) => {
    if (!p.feasible) return { ...p, badges: [] };
    const badges: Plan['badges'] = [];
    if (p.id === fastest.id) badges.push('fastest');
    if (p.id === cheapest.id) badges.push('cheapest');
    if (p.id === best.id) badges.push('best');
    return { ...p, badges };
  });
}

function actionWord(plan: Plan): string {
  if (plan.kind === 'taxi') return '全程打车';
  if (plan.kind === 'walk') return `步行到 ${plan.station.name} 上车`;
  return `打到 ${plan.station.name} 上车`;
}

/** 根据偏好生成推荐结论与可解释理由 */
export function recommendPlan(
  plans: Plan[],
  preference: Preference,
  taxiPlan?: Plan | null,
): Recommendation | null {
  const feasible = plans.filter((p) => p.feasible);
  if (feasible.length === 0) return null;

  const sorted = [...feasible].sort((a, b) => a.score - b.score);
  const best = sorted[0];
  const timeWord =
    preference === 'time' ? '按「省时优先」' : preference === 'money' ? '按「省钱优先」' : '按「综合权衡」';

  if (feasible.length === 1) {
    if (best.kind === 'taxi') {
      return {
        planId: best.id,
        reason: `你选择了直接打车：全程约 ${best.ride.distanceKm} 公里、${Math.round(best.totalTimeMin)} 分钟（含叫车等待），预估车费约 ¥${best.totalCost}。`,
        alternative: '想省钱的话，可以切回「优先公共交通」，看看打车接驳 + 地铁是否更便宜。',
        confidence: 'low',
        tie: false,
      };
    }
    return {
      planId: best.id,
      reason: `当前条件下只有一套可行方案：${actionWord(best)}，全程约 ${Math.round(best.totalTimeMin)} 分钟、¥${best.totalCost}。`,
      alternative: '把换乘、步行或打车条件放宽一些，可以看到更多取舍不同的方案。',
      confidence: 'low',
      tie: false,
    };
  }

  const other = sorted[1];
  const timeDiff = round1(other.totalTimeMin - best.totalTimeMin); // >0 表示推荐方案更快
  const costDiff = round1(best.totalCost - other.totalCost); // >0 表示推荐方案更贵
  const absTime = Math.abs(timeDiff);
  const absCost = Math.abs(costDiff);
  const tie = absTime <= TIE_THRESHOLD.timeMin && absCost <= TIE_THRESHOLD.cost;

  const parts = [`全程约 ${Math.round(best.totalTimeMin)} 分钟、¥${best.totalCost}`];
  if (absCost >= 0.5) parts.push(costDiff < 0 ? `比另一套省 ${round1(-costDiff)} 元` : `比另一套贵 ${round1(costDiff)} 元`);
  if (absTime >= 0.5) parts.push(timeDiff < 0 ? `快 ${round1(-timeDiff)} 分钟` : `慢 ${round1(timeDiff)} 分钟`);

  const reason = tie
    ? `${actionWord(best)}和${actionWord(other)}差别不大（时间差约 ${round1(absTime)} 分钟、费用差约 ${round1(absCost)} 元），选哪个都可以。`
    : `${timeWord}推荐${actionWord(best)}：${parts.join('，')}。`;

  let alternative = `另一套可行方案是${actionWord(other)}（约 ${Math.round(other.totalTimeMin)} 分钟、¥${other.totalCost}），可以按自己更在意的点选择。`;

  // 全程打车明显更快时，提示用户还有这个选项
  if (taxiPlan?.feasible && taxiPlan.id !== best.id && taxiPlan.id !== other.id) {
    const faster = round1(best.totalTimeMin - taxiPlan.totalTimeMin);
    if (faster > 5) {
      alternative += ` 全程打车约 ${Math.round(taxiPlan.totalTimeMin)} 分钟、¥${taxiPlan.totalCost}，比推荐方案快约 ${faster} 分钟。`;
    }
  }

  const confidence: Recommendation['confidence'] =
    absTime >= 8 || absCost >= 6 ? 'high' : absTime >= 4 || absCost >= 3 ? 'medium' : 'low';

  return { planId: best.id, reason, alternative, confidence: tie ? 'low' : confidence, tie };
}
