import { PrismaClient } from '@prisma/client';

export interface RawContext {
  connectionType?: string | null;
  effectiveType?: string | null;
  downlink?: number | null;
  rtt?: number | null;
  saveData?: boolean | null;
  batteryLevel?: number | null;
  batteryCharging?: boolean | null;
  latitude?: number | null;
  longitude?: number | null;
  speed?: number | null;
  accuracy?: number | null;
  pageVisibility?: string | null;
  deviceType?: string | null;
  isOnline: boolean;
  localHour: number;
  timezone: string;
}

export interface ClassifiedContext {
  networkState: 'STRONG' | 'MODERATE' | 'WEAK' | 'OFFLINE';
  batteryState: 'HEALTHY' | 'LOW' | 'CRITICAL';
  activityState: 'ACTIVE' | 'IDLE' | 'MOVING' | 'STATIONARY';
  timeWindow: 'WORKING_HOURS' | 'QUIET_HOURS';
}

export interface Thresholds {
  weakNetworkRtt: number;
  moderateNetworkRtt: number;
  lowBatteryLevel: number;
  criticalBatteryLevel: number;
  quietHoursStart: number;
  quietHoursEnd: number;
  idleThresholdMinutes: number;
  movingSpeedKmh: number;
}

export const DEFAULT_THRESHOLDS: Thresholds = {
  weakNetworkRtt: 400,
  moderateNetworkRtt: 150,
  lowBatteryLevel: 0.2,
  criticalBatteryLevel: 0.05,
  quietHoursStart: 23,
  quietHoursEnd: 7,
  idleThresholdMinutes: 5,
  movingSpeedKmh: 3,
};

export async function loadThresholds(prisma: PrismaClient, userId: string): Promise<Thresholds> {
  const rows = await prisma.thresholdConfig.findMany({ where: { userId } });
  const merged = { ...DEFAULT_THRESHOLDS };
  for (const row of rows) {
    const key = row.key as keyof Thresholds;
    const val = parseFloat(row.value);
    if (!isNaN(val)) merged[key] = val;
  }
  return merged;
}

export function classifyContext(raw: RawContext, thresholds: Thresholds): ClassifiedContext {
  // Network
  let networkState: ClassifiedContext['networkState'];
  if (!raw.isOnline) {
    networkState = 'OFFLINE';
  } else if (raw.effectiveType === 'slow-2g' || raw.effectiveType === '2g') {
    networkState = 'WEAK';
  } else if (raw.rtt != null) {
    if (raw.rtt > thresholds.weakNetworkRtt) networkState = 'WEAK';
    else if (raw.rtt > thresholds.moderateNetworkRtt) networkState = 'MODERATE';
    else networkState = 'STRONG';
  } else if (raw.downlink != null) {
    if (raw.downlink < 0.5) networkState = 'WEAK';
    else if (raw.downlink < 2) networkState = 'MODERATE';
    else networkState = 'STRONG';
  } else {
    // No network API data but online
    networkState = raw.effectiveType === '4g' ? 'STRONG' : 'MODERATE';
  }

  // Battery
  let batteryState: ClassifiedContext['batteryState'];
  if (raw.batteryLevel == null) {
    batteryState = 'HEALTHY';
  } else if (raw.batteryLevel <= thresholds.criticalBatteryLevel) {
    batteryState = 'CRITICAL';
  } else if (raw.batteryLevel <= thresholds.lowBatteryLevel) {
    batteryState = 'LOW';
  } else {
    batteryState = 'HEALTHY';
  }

  // Activity
  let activityState: ClassifiedContext['activityState'];
  if (raw.speed != null && raw.speed * 3.6 >= thresholds.movingSpeedKmh) {
    activityState = 'MOVING';
  } else if (raw.speed != null) {
    activityState = 'STATIONARY';
  } else if (raw.pageVisibility === 'hidden') {
    activityState = 'IDLE';
  } else {
    activityState = 'ACTIVE';
  }

  // Time window
  const h = raw.localHour;
  const qStart = thresholds.quietHoursStart;
  const qEnd = thresholds.quietHoursEnd;
  let timeWindow: ClassifiedContext['timeWindow'];
  if (qStart > qEnd) {
    // e.g. 23:00 → 07:00 (crosses midnight)
    timeWindow = h >= qStart || h < qEnd ? 'QUIET_HOURS' : 'WORKING_HOURS';
  } else {
    timeWindow = h >= qStart && h < qEnd ? 'QUIET_HOURS' : 'WORKING_HOURS';
  }

  return { networkState, batteryState, activityState, timeWindow };
}
