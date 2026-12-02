import { Thresholds } from './contextClassifier';
export type ParamKey = 'network' | 'battery' | 'location' | 'activity';
export declare const PARAM_KEYS: ParamKey[];
/** How quickly (minutes) each parameter's reading decays to half confidence. */
export declare const PARAM_HALF_LIFE_MIN: Record<ParamKey, number>;
/** Default source reliability per parameter (browser API provenance). */
export declare const DEFAULT_SOURCE_RELIABILITY: Record<ParamKey, number>;
export type ParamValidity = 'VERIFIED' | 'STALE' | 'CONFLICT' | 'MISSING';
export interface ParamReading {
    key: ParamKey;
    reportedValue: string;
    lastUpdated: Date;
    ageMinutes: number;
    sourceReliability: number;
    freshness: number;
    consistency: number;
    quality: number;
    validity: ParamValidity;
    issues: string[];
}
export interface TrustResult {
    overall: number;
    freshness: number;
    reliability: number;
    consistency: number;
    params: ParamReading[];
    decision: 'USE_CONTEXT' | 'REVALIDATE' | 'IGNORE_CONTEXT';
    thresholdsUsed: TrustThresholds;
    rationale: string[];
}
export interface TrustThresholds {
    useContext: number;
    conservativeDelivery: number;
    aggressiveChannelSwitch: number;
    formatAdaptation: number;
    quietHoursDefer: number;
}
export declare const TRUST_WEIGHTS: {
    freshness: number;
    reliability: number;
    consistency: number;
};
export declare const DEFAULT_TRUST_THRESHOLDS: TrustThresholds;
/** Raw evidence for one parameter as observed on the device. */
export interface ParamEvidence {
    available: boolean;
    lastUpdated: Date;
    reportedValue: string;
    effectiveType?: string | null;
    rtt?: number | null;
    downlink?: number | null;
    isOnline?: boolean;
    batteryLevel?: number | null;
    batteryCharging?: boolean | null;
    batteryStableSnapshots?: number;
    lat?: number | null;
    lng?: number | null;
    accuracy?: number | null;
    locationFreshAt?: Date | null;
    activityFreshAt?: Date | null;
    speed?: number | null;
    pageVisibility?: string | null;
    activityReported?: string;
}
export interface ContextBundle {
    network: ParamEvidence;
    battery: ParamEvidence;
    location: ParamEvidence;
    activity: ParamEvidence;
}
export declare function evaluateTrust(bundle: ContextBundle, thresholds?: Thresholds, trustThresholds?: TrustThresholds, reliabilityOverrides?: Partial<Record<ParamKey, number>>, now?: Date): TrustResult;
export interface DeliveryRecommendation {
    action: 'USE_ADAPTIVE' | 'CONSERVATIVE' | 'CONSERVATIVE_FALLBACK';
    adaptiveAllowed: boolean;
    channelSwitchAllowed: boolean;
    formatAdaptationAllowed: boolean;
    quietHoursDeferAllowed: boolean;
    criticalNeverDeferred: boolean;
    revalidateWhen: string;
    explanation: string[];
}
export declare function recommendDelivery(trust: TrustResult, priority: 'URGENT' | 'NORMAL' | 'LOW'): DeliveryRecommendation;
/** Neutral, safe context to feed the existing decision engine when trust is low. */
export declare function sanitizeContextForDecision(trust: TrustResult): {
    networkState: string;
    batteryState: string;
    activityState: string;
};
interface DeviceContextRow {
    timestamp: Date;
    connectionType: string | null;
    effectiveType: string | null;
    downlink: number | null;
    rtt: number | null;
    isOnline: boolean;
    batteryLevel: number | null;
    batteryCharging: boolean | null;
    latitude: number | null;
    longitude: number | null;
    speed: number | null;
    accuracy: number | null;
    pageVisibility: string | null;
    localHour: number;
}
export declare function buildBundleFromHistory(history: DeviceContextRow[]): ContextBundle;
export interface ScenarioResult {
    key: 'A' | 'B' | 'C' | 'D';
    title: string;
    description: string;
    simulated: true;
    trust: TrustResult;
    unreliableParams: string[];
    explanation: string[];
}
export declare function runScenarios(thresholds?: Thresholds, now?: Date): ScenarioResult[];
export {};
//# sourceMappingURL=trustEngine.d.ts.map