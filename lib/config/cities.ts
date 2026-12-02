import type { Preference } from '@/lib/types';

export interface FareTier {
  upToKm: number;
  fare: number;
}

export interface CityFareConfig {
  /** 行政区划代码，作为城市计价配置的键 */
  adcode: string;
  cityName: string;
  /** 出租车起步价（元） */
  baseFare: number;
  /** 起步价包含里程（公里） */
  baseDistanceKm: number;
  /** 里程单价（元/公里） */
  pricePerKm: number;
  /** 低速/时长单价（元/分钟） */
  pricePerMin: number;
  /** 叫车平均等待时长（分钟），仅用于时间估算 */
  averageWaitMin: number;
  /** 地铁按里程计价的阶梯 */
  metroTiers: FareTier[];
  /** 超出最高阶梯后，每多少公里加多少元 */
  metroExtra: { perKm: number; fare: number };
}

/** 未收录城市使用这套参数兜底 */
export const NATIONAL_DEFAULT: CityFareConfig = {
  adcode: '000000',
  cityName: '全国默认',
  baseFare: 10,
  baseDistanceKm: 3,
  pricePerKm: 2.2,
  pricePerMin: 0.4,
  averageWaitMin: 5,
  metroTiers: [
    { upToKm: 6, fare: 2 },
    { upToKm: 12, fare: 3 },
    { upToKm: 22, fare: 4 },
    { upToKm: 32, fare: 5 },
  ],
  metroExtra: { perKm: 20, fare: 1 },
};

const defaultMetro = { tiers: NATIONAL_DEFAULT.metroTiers, extra: NATIONAL_DEFAULT.metroExtra };

export const shenyang: CityFareConfig = {
  adcode: '210100',
  cityName: '沈阳',
  baseFare: 9,
  baseDistanceKm: 3,
  pricePerKm: 2,
  pricePerMin: 0.35,
  averageWaitMin: 5,
  metroTiers: defaultMetro.tiers,
  metroExtra: defaultMetro.extra,
};

/**
 * 各城市出租车运价的近似值，来源为公开运价标准的折算，
 * 不含夜间加价、燃油附加费与平台动态调价，仅用于相对比较。
 */
const CITY_LIST: CityFareConfig[] = [
  shenyang,
  { adcode: '110000', cityName: '北京', baseFare: 13, baseDistanceKm: 3, pricePerKm: 2.3, pricePerMin: 0.5, averageWaitMin: 6,
    metroTiers: [{ upToKm: 6, fare: 3 }, { upToKm: 12, fare: 4 }, { upToKm: 22, fare: 5 }, { upToKm: 32, fare: 6 }],
    metroExtra: { perKm: 20, fare: 1 } },
  { adcode: '310000', cityName: '上海', baseFare: 14, baseDistanceKm: 3, pricePerKm: 2.5, pricePerMin: 0.4, averageWaitMin: 5,
    metroTiers: [{ upToKm: 6, fare: 3 }, { upToKm: 16, fare: 4 }, { upToKm: 26, fare: 5 }, { upToKm: 36, fare: 6 }],
    metroExtra: { perKm: 10, fare: 1 } },
  { adcode: '440100', cityName: '广州', baseFare: 12, baseDistanceKm: 2.5, pricePerKm: 2.6, pricePerMin: 0.4, averageWaitMin: 5,
    metroTiers: defaultMetro.tiers, metroExtra: defaultMetro.extra },
  { adcode: '440300', cityName: '深圳', baseFare: 10, baseDistanceKm: 2, pricePerKm: 2.6, pricePerMin: 0.4, averageWaitMin: 5,
    metroTiers: defaultMetro.tiers, metroExtra: defaultMetro.extra },
  { adcode: '510100', cityName: '成都', baseFare: 8, baseDistanceKm: 2, pricePerKm: 1.9, pricePerMin: 0.3, averageWaitMin: 5,
    metroTiers: defaultMetro.tiers, metroExtra: defaultMetro.extra },
  { adcode: '500000', cityName: '重庆', baseFare: 10, baseDistanceKm: 3, pricePerKm: 2, pricePerMin: 0.4, averageWaitMin: 5,
    metroTiers: defaultMetro.tiers, metroExtra: defaultMetro.extra },
  { adcode: '330100', cityName: '杭州', baseFare: 11, baseDistanceKm: 3, pricePerKm: 2.5, pricePerMin: 0.4, averageWaitMin: 5,
    metroTiers: defaultMetro.tiers, metroExtra: defaultMetro.extra },
  { adcode: '320100', cityName: '南京', baseFare: 11, baseDistanceKm: 3, pricePerKm: 2.4, pricePerMin: 0.4, averageWaitMin: 5,
    metroTiers: defaultMetro.tiers, metroExtra: defaultMetro.extra },
  { adcode: '420100', cityName: '武汉', baseFare: 10, baseDistanceKm: 3, pricePerKm: 2, pricePerMin: 0.4, averageWaitMin: 5,
    metroTiers: defaultMetro.tiers, metroExtra: defaultMetro.extra },
  { adcode: '610100', cityName: '西安', baseFare: 8.5, baseDistanceKm: 3, pricePerKm: 2, pricePerMin: 0.35, averageWaitMin: 5,
    metroTiers: defaultMetro.tiers, metroExtra: defaultMetro.extra },
  { adcode: '120000', cityName: '天津', baseFare: 11, baseDistanceKm: 3, pricePerKm: 2.2, pricePerMin: 0.4, averageWaitMin: 5,
    metroTiers: defaultMetro.tiers, metroExtra: defaultMetro.extra },
  { adcode: '370200', cityName: '青岛', baseFare: 10, baseDistanceKm: 3, pricePerKm: 2, pricePerMin: 0.35, averageWaitMin: 5,
    metroTiers: defaultMetro.tiers, metroExtra: defaultMetro.extra },
  { adcode: '210200', cityName: '大连', baseFare: 10, baseDistanceKm: 3, pricePerKm: 2, pricePerMin: 0.35, averageWaitMin: 5,
    metroTiers: defaultMetro.tiers, metroExtra: defaultMetro.extra },
  { adcode: '230100', cityName: '哈尔滨', baseFare: 9, baseDistanceKm: 3, pricePerKm: 1.9, pricePerMin: 0.3, averageWaitMin: 5,
    metroTiers: defaultMetro.tiers, metroExtra: defaultMetro.extra },
  { adcode: '430100', cityName: '长沙', baseFare: 8, baseDistanceKm: 2, pricePerKm: 2, pricePerMin: 0.35, averageWaitMin: 5,
    metroTiers: defaultMetro.tiers, metroExtra: defaultMetro.extra },
  { adcode: '410100', cityName: '郑州', baseFare: 8, baseDistanceKm: 2, pricePerKm: 1.8, pricePerMin: 0.3, averageWaitMin: 5,
    metroTiers: defaultMetro.tiers, metroExtra: defaultMetro.extra },
  { adcode: '370100', cityName: '济南', baseFare: 9, baseDistanceKm: 3, pricePerKm: 2, pricePerMin: 0.35, averageWaitMin: 5,
    metroTiers: defaultMetro.tiers, metroExtra: defaultMetro.extra },
  { adcode: '320500', cityName: '苏州', baseFare: 10, baseDistanceKm: 3, pricePerKm: 2.3, pricePerMin: 0.4, averageWaitMin: 5,
    metroTiers: defaultMetro.tiers, metroExtra: defaultMetro.extra },
  { adcode: '350200', cityName: '厦门', baseFare: 10, baseDistanceKm: 3, pricePerKm: 2.2, pricePerMin: 0.4, averageWaitMin: 5,
    metroTiers: defaultMetro.tiers, metroExtra: defaultMetro.extra },
];

export const cityConfigs: Record<string, CityFareConfig> = Object.fromEntries(
  CITY_LIST.map((c) => [c.adcode, c]),
);

/** 根据起点城市 adcode 取计价参数，未收录则用全国默认值 */
export function resolveCityConfig(adcode?: string | null): CityFareConfig {
  if (!adcode) return NATIONAL_DEFAULT;
  return cityConfigs[adcode] ?? NATIONAL_DEFAULT;
}

/** 偏好权重：时间 vs 金钱 */
export const PREFERENCE_WEIGHTS: Record<Preference, { time: number; money: number }> = {
  time: { time: 0.85, money: 0.15 },
  money: { time: 0.15, money: 0.85 },
  balance: { time: 0.5, money: 0.5 },
};

/** 判定「两方案差异不大」的阈值 */
export const TIE_THRESHOLD = { timeMin: 3, cost: 2 };

/** 接驳站距离起点小于该值时不建议打车 */
export const WALK_TO_STATION_KM = 1;

/** 候选 B 站与 A 站的最小间距，过近则不打车 */
export const MIN_STATION_GAP_KM = 2;

/** 打车接驳的里程上限，超过则不把换乘站作为候选 */
export const MAX_TAXI_KM = 12;

/** 换乘次数「不限」的哨兵值 */
export const TRANSFER_UNLIMITED = 99;

/** 步行上限「不限」的哨兵值 */
export const WALK_UNLIMITED = 0;

/** 公交单次票价（元），接口未返回票价时兜底 */
export const BUS_FARE = 2;

/** 步行速度（米/分钟），用于估算步行耗时 */
export const WALK_SPEED_M_PER_MIN = 75;

/** 地铁进站安检 + 走到站台的固定时间 */
export const STATION_ENTRY_MIN = 2;

/** 地铁平均候车时间（分钟），按发车间隔取中位数 */
export const METRO_WAIT_MIN = 4;

/** 步行接驳的可行性上限（米），超过则建议打车 */
export const MAX_WALK_TO_STATION_M = 2500;

/** 「不打车」方案里可接受的步行距离上限（米），超过不参与推荐 */
export const MAX_WALK_PLAN_M = 1600;

/** 默认约束：不限换乘、只坐地铁、不限步行、打车随意、不限预算 */
export const DEFAULT_CONSTRAINTS: import('@/lib/types').PlanConstraints = {
  maxTransfers: TRANSFER_UNLIMITED,
  allowBus: false,
  maxWalkM: WALK_UNLIMITED,
  taxiStrategy: 'any',
  maxBudget: null,
};
