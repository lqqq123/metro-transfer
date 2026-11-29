export type Preference = 'time' | 'money' | 'balance';

/** 出行方式偏好：优先公共交通（打车+地铁） / 直接打车 */
export type TravelMode = 'transit' | 'taxi';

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

/** 一段地铁行程（从某个接驳站上车到终点） */
export interface MetroLeg {
  durationMin: number;
  cost: number;
  transferCount: number;
  walkingM: number;
  distanceKm: number;
  /** 乘坐站数 */
  stopCount: number;
  /** 线路描述，如「地铁1号线 → 换乘地铁2号线」 */
  lineSummary: string;
  /** 数据来源：接口返回 or 里程估算 */
  fareSource: 'api' | 'estimated';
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

/** 单个方案 */
export interface Plan {
  id: string;
  /** 方案 A / 方案 B / 全程打车 */
  label: string;
  /** combined = 打车接驳 + 地铁；taxi = 全程打车 */
  kind: 'combined' | 'taxi';
  station: MetroStop;
  ride: RideSegment;
  metro: MetroLeg;
  totalTimeMin: number;
  totalCost: number;
  totalDistanceKm: number;
  transferCount: number;
  walkingM: number;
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
  /** A 站上车的完整地铁行程 */
  metroFromA: MetroLeg;
  candidateA: MetroStop | null;
  candidateB: MetroStop | null;
  rideA: RideSegment | null;
  rideB: RideSegment | null;
  /** B 站上车的剩余地铁行程 */
  metroFromB: MetroLeg | null;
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
  disclaimers: string[];
}

export interface ApiErrorBody {
  ok: false;
  code: 'NO_METRO' | 'SAME_POINT' | 'UPSTREAM' | 'BAD_REQUEST' | 'NO_ROUTE';
  message: string;
}
