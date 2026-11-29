import { PREFERENCE_WEIGHTS, TIE_THRESHOLD } from '@/lib/config/cities';
import type { Plan, Preference, Recommendation } from '@/lib/types';

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * 可解释的加权打分：先把时间/费用分别除以「两方案中的最优值」做归一化，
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
    return {
      ...p,
      score: round1((weights.time * timeRatio + weights.money * costRatio) * 1000) / 1000,
    };
  });
}

/** 根据偏好生成推荐结论与可解释理由 */
export function recommendPlan(
  plans: Plan[],
  preference: Preference,
  taxiPlan?: Plan | null,
): Recommendation | null {
  const feasible = plans.filter((p) => p.feasible);
  if (feasible.length === 0) return null;

  if (feasible.length === 1) {
    const only = feasible[0];
    if (only.kind === 'taxi') {
      return {
        planId: only.id,
        reason: `你选择了直接打车：全程约 ${only.ride.distanceKm} 公里、${Math.round(only.totalTimeMin)} 分钟（含叫车等待），预估车费约 ¥${only.totalCost}。`,
        alternative: '想省钱的话，可以切回「优先公共交通」，看看打车接驳 + 地铁是否更便宜。',
        confidence: 'low',
        tie: false,
      };
    }
    return {
      planId: only.id,
      reason: `本线路只有 ${only.station.name} 一个可行接驳点：打车 ${only.ride.distanceKm} 公里接上地铁后换乘 ${only.transferCount} 次。`,
      alternative: '若想对比更多接驳站，可在结果页备注中反馈你的常用路线。',
      confidence: 'low',
      tie: false,
    };
  }

  const sorted = [...plans].sort((a, b) => a.score - b.score);
  const best = sorted[0];
  const other = sorted.find((p) => p.id !== best.id)!;

  const timeDiff = round1(other.totalTimeMin - best.totalTimeMin); // >0 表示推荐方案更快
  const costDiff = round1(best.totalCost - other.totalCost); // >0 表示推荐方案更贵
  const absTime = Math.abs(timeDiff);
  const absCost = Math.abs(costDiff);

  const tie = absTime <= TIE_THRESHOLD.timeMin && absCost <= TIE_THRESHOLD.cost;

  const reasons: string[] = [];
  if (costDiff > 0.5) reasons.push(`打车费多花约 ${round1(costDiff)} 元`);
  if (costDiff < -0.5) reasons.push(`打车费省下约 ${round1(-costDiff)} 元`);
  if (timeDiff > 0.5) reasons.push(`总耗时节省约 ${round1(timeDiff)} 分钟`);
  if (timeDiff < -0.5) reasons.push(`总耗时要多 ${round1(-timeDiff)} 分钟`);

  const timeWord = preference === 'time' ? '按「省时优先」' : preference === 'money' ? '按「省钱优先」' : '按「均衡」';

  // 全程打车胜出：单独措辞，避免出现「打到全程打车上车」这种句子
  if (best.kind === 'taxi') {
    const faster = round1(other.totalTimeMin - best.totalTimeMin);
    const cheaper = round1(best.totalCost - other.totalCost);
    const parts = [`约 ${Math.round(best.totalTimeMin)} 分钟、¥${best.totalCost}`];
    if (faster > 0.5) parts.push(`比打车接驳 + 地铁快约 ${faster} 分钟`);
    if (cheaper > 0.5) parts.push(`但车费多约 ${cheaper} 元`);
    return {
      planId: best.id,
      reason: `${timeWord}推荐直接全程打车：${parts.join('，')}。`,
      alternative: `最省钱的地铁方案是打到 ${other.station.name}，总耗时约 ${Math.round(other.totalTimeMin)} 分钟、¥${other.totalCost}。`,
      confidence: faster >= 8 ? 'high' : faster >= 4 ? 'medium' : 'low',
      tie: false,
    };
  }


  let reason: string;
  if (tie) {
    reason = `两方案差异不大（时间差约 ${round1(absTime)} 分钟、费用差约 ${round1(absCost)} 元），选哪个都可以，按个人偏好挑即可。`;
  } else if (reasons.length > 0) {
    reason = `${timeWord}推荐打到 ${best.station.name} 上车：相比 ${other.station.name}，${reasons.join('，')}。`;
  } else {
    reason = `${timeWord}推荐打到 ${best.station.name} 上车。`;
  }

  const otherSaving = round1(best.totalCost - other.totalCost);
  const otherCosting = round1(best.totalTimeMin - other.totalTimeMin);
  const altParts: string[] = [];
  if (otherSaving > 0.5) altParts.push(`省 ${otherSaving} 元`);
  if (otherCosting > 0.5) altParts.push(`多花 ${otherCosting} 分钟`);
  let alternative = altParts.length
    ? `如果更在意这两点，方案${other.label}（打到 ${other.station.name}）${altParts.join('、')}。`
    : `方案${other.label}（打到 ${other.station.name}）也是可行备选。`;

  // 全程打车明显更快时，提示用户还有这个选项
  if (taxiPlan?.feasible && taxiPlan.id !== best.id) {
    const faster = round1(best.totalTimeMin - taxiPlan.totalTimeMin);
    if (faster > 5) {
      alternative += ` 全程打车约 ${Math.round(taxiPlan.totalTimeMin)} 分钟、¥${taxiPlan.totalCost}，比推荐方案快约 ${faster} 分钟，赶时间可直接打车。`;
    }
  }

  const confidence: Recommendation['confidence'] =
    absTime >= 8 || absCost >= 6 ? 'high' : absTime >= 4 || absCost >= 3 ? 'medium' : 'low';

  return { planId: best.id, reason, alternative, confidence: tie ? 'low' : confidence, tie };
}
