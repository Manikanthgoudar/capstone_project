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
export declare const DEFAULT_THRESHOLDS: Thresholds;
export declare function loadThresholds(prisma: PrismaClient, userId: string): Promise<Thresholds>;
export declare function classifyContext(raw: RawContext, thresholds: Thresholds): ClassifiedContext;
//# sourceMappingURL=contextClassifier.d.ts.map