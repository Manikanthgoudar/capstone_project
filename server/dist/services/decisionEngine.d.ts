import { ClassifiedContext, Thresholds } from './contextClassifier';
interface PolicyRow {
    id: string;
    ownerId: string;
    name: string;
    description: string | null;
    conditionJson: string;
    actionJson: string;
    sortOrder: number;
    enabled: boolean;
    createdAt: Date;
    updatedAt: Date;
}
export type Channel = 'IN_APP' | 'PUSH' | 'EMAIL' | 'SMS';
export type Timing = 'IMMEDIATE' | 'DEFER_NETWORK' | 'DEFER_QUIET_HOURS' | 'DEFER_BATTERY' | 'BATCH';
export type Format = 'FULL' | 'COMPACT' | 'SUMMARY';
export type Priority = 'URGENT' | 'NORMAL' | 'LOW';
export interface Decision {
    channel: Channel;
    timing: Timing;
    format: Format;
    reason: string;
    deferUntil?: Date;
}
export interface PolicyCondition {
    networkState?: string[];
    batteryState?: string[];
    activityState?: string[];
    timeWindow?: string[];
    priority?: string[];
}
export interface PolicyAction {
    channel?: Channel;
    timing?: Timing;
    format?: Format;
}
export declare function evaluateDecision(context: ClassifiedContext & {
    isOnline: boolean;
    localHour: number;
    timezone: string;
}, priority: Priority, thresholds?: Thresholds, customPolicies?: PolicyRow[]): Decision;
export {};
//# sourceMappingURL=decisionEngine.d.ts.map