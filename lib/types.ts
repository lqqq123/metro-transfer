export type Preference = 'time' | 'money' | 'balance';

/** 出行方式偏好：优先公共交通（打车+地铁） / 直接打车 */
export type TravelMode = 'transit' | 'taxi';

/** 打车策略：不打车 / 只打一段 / 都可以 */
export type TaxiStrategy = 'none' | 'one' | 'any';

/** 用户可自定义的行程约束 */
export interface PlanConstraints {
  /** 最多换乘次数，99 表示不限 */
  maxTransfers: number;
  /** 是否允许公交（false = 只坐地铁） */
  allowBus: boolean;
  /** 步行上限（米），0 表示不限 */
  maxWalkM: number;
  /** 打车策略 */
  taxiStrategy: TaxiStrategy;
  /** 预算上限（元），null 表示不限 */
  maxBudget: number | null;
}

export interface GeoPoint {
  name: string;
  lng: number;
  lat: number;
  address?: string;
  /** 所在城市行政区划代码，用于匹配当地计价规则 */
  adcode?: string;
  cityName?: string;
}

export interface PoiItem {
  id: string;
  name: string;
  address: string;
  lng: number;
  lat: number;
  adcode?: string;
  cityName?: string;
}

/** 地铁路线上的一个站点 */
export interface MetroStop {
  name: string;
  lng: number;
  lat: number;
  /** 在整条地铁路线中的顺序，从 1 开始 */
  order: number;
  /** 经过该站的线路名，如 ["地铁1号线", "地铁2号线"] 表示换乘站 */
  lines: string[];
  isTransfer: boolean;
}

/** 一段公共交通行程（从某个接驳站上车到终点，可含公交） */
export interface MetroLeg {
  durationMin: number;
  cost: number;
  transferCount: number;
  walkingM: number;
  distanceKm: number;
  /** 乘坐站数 */
  stopCount: number;
  /** 线路描述，如「地铁1号线 → 换乘 214路」 */
  lineSummary: string;
  /** 数据来源：接口返回 or 里程估算 */
  fareSource: 'api' | 'estimated';
  /** 公交段数量 */
  busCount: number;
  /** 公交段里程 */
  busDistanceKm: number;
  /** 公交票价合计 */
  busCost: number;
}

/** 打车接驳段 */
export interface RideSegment {
  distanceKm: number;
  /** 车程（不含等待） */
  durationMin: number;
  /** 叫车平均等待，固定估值 */
  waitMin: number;
  /** 预估车费 */
  fare: number;
  feasible: boolean;
  note?: string;
}

/** 行程中的一段，用于详情页时间轴 */
export type LegKind = 'walk' | 'taxi' | 'bus' | 'metro';

export interface ItineraryLeg {
  kind: LegKind;
  title: string;
  from: string;
  to: string;
  distanceKm?: number;
  durationMin: number;
  stopCount?: number;
  cost?: number;
}

/** 方案角标 */
export type PlanBadge = 'fastest' | 'cheapest' | 'best';

/** 单个候选接驳站 */
export interface TransitCandidate {
  key: 'A' | 'B' | 'WALK';
  station: MetroStop;
  /** 打车接驳段；null 表示步行接驳（不打车） */
  ride: RideSegment | null;
  /** 起点到站的步行距离（打车方案为 0） */
  walkToStationM: number;
  metro: MetroLeg;
  itinerary: ItineraryLeg[];
}

/** 单个方案 */
export interface Plan {
  id: string;
  /** 方案 A / 方案 B / 步行接驳 / 全程打车 */
  label: string;
  /** combined = 打车接驳 + 公共交通；walk = 步行接驳；taxi = 全程打车 */
  kind: 'combined' | 'walk' | 'taxi';
  station: MetroStop;
  ride: RideSegment;
  metro: MetroLeg;
  totalTimeMin: number;
  totalCost: number;
  totalDistanceKm: number;
  transferCount: number;
  walkingM: number;
  /** 起点到接驳站的步行距离（打车方案为 0） */
  walkToStationM: number;
  /** 角标：用时最短 / 金额最少 / 综合最优 */
  badges: PlanBadge[];
  /** 详细行程 */
  itinerary: ItineraryLeg[];
  /** 归一化加权得分，越低越优 */
  score: number;
  feasible: boolean;
  infeasibleReason?: string;
}

export interface Recommendation {
  planId: string | null;
  reason: string;
  alternative: string;
  confidence: 'high' | 'medium' | 'low';
  /** 两方案差异在误差范围内 */
  tie: boolean;
}

/** 一次路线分析后的中间结果，供 buildPlans 消费 */
export interface RouteAnalysis {
  mode: 'live' | 'mock';
  travelMode: TravelMode;
  /** 本次采用的费用城市名称 */
  fareCity: string;
  origin: GeoPoint;
  destination: GeoPoint;
  hasMetro: boolean;
  metroStops: MetroStop[];
  transferCount: number;
  /** 候选接驳站（含打车接驳与步行接驳） */
  candidates: TransitCandidate[];
  /** 起点直达终点的全程打车段（作为参考基线） */
  directRide: RideSegment | null;
  /** 供前端展示的路线概览 */
  routeSummary: string;
  notice?: string;
  warning?: string;
}

export interface PlanResult {
  ok: boolean;
  mode: 'live' | 'mock';
  travelMode: TravelMode;
  origin: GeoPoint;
  destination: GeoPoint;
  preference: Preference;
  constraints: PlanConstraints;
  hasMetro: boolean;
  routeSummary: string;
  metroStops: MetroStop[];
  plans: Plan[];
  /** 全程打车参考方案（公共交通模式下用于对比「是不是直接打车更快」） */
  taxiPlan: Plan | null;
  /** 本次计价采用的费用城市，如「北京」「全国默认」 */
  fareCity: string;
  /** 同行人数，>1 时打车费按人数分摊（人均） */
  passengers: number;
  recommendation: Recommendation | null;
  notice?: string;
  warning?: string;
  /** 条件过严、部分条件被放宽时的提示 */
  constraintNotice?: string;
  disclaimers: string[];
}

export interface ApiErrorBody {
  ok: false;
  code: 'NO_METRO' | 'SAME_POINT' | 'UPSTREAM' | 'BAD_REQUEST' | 'NO_ROUTE';
  message: string;
}
