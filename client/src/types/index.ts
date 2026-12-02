export type Priority = 'URGENT' | 'NORMAL' | 'LOW';
export type Channel = 'IN_APP' | 'PUSH' | 'EMAIL' | 'SMS';
export type Format = 'FULL' | 'COMPACT' | 'SUMMARY';
export type Timing = 'IMMEDIATE' | 'DEFER_NETWORK' | 'DEFER_QUIET_HOURS' | 'DEFER_BATTERY' | 'BATCH';
export type MessageStatus = 'QUEUED' | 'DEFERRED' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';
export type NetworkState = 'STRONG' | 'MODERATE' | 'WEAK' | 'OFFLINE';
export type BatteryState = 'HEALTHY' | 'LOW' | 'CRITICAL';
export type ActivityState = 'ACTIVE' | 'IDLE' | 'MOVING' | 'STATIONARY';
export type TimeWindow = 'WORKING_HOURS' | 'QUIET_HOURS';

export interface User {
  id: string;
  email: string;
  name: string;
  role: string;
  timezone: string;
}

export interface DeviceContext {
  id: string;
  userId: string;
  timestamp: string;
  connectionType: string | null;
  effectiveType: string | null;
  downlink: number | null;
  rtt: number | null;
  saveData: boolean | null;
  batteryLevel: number | null;
  batteryCharging: boolean | null;
  latitude: number | null;
  longitude: number | null;
  speed: number | null;
  accuracy: number | null;
  pageVisibility: string | null;
  deviceType: string | null;
  isOnline: boolean;
  localHour: number;
  timezone: string;
  networkState: NetworkState;
  batteryState: BatteryState;
  activityState: ActivityState;
  timeWindow: TimeWindow;
}

export interface Decision {
  channel: Channel;
  timing: Timing;
  format: Format;
  reason: string;
  deferUntil?: string;
}

export interface MessageRecipient {
  id: string;
  messageId: string;
  recipientId: string;
  status: MessageStatus;
  channel: Channel | null;
  format: Format | null;
  decisionReason: string;
  retryCount: number;
  lastError: string | null;
  queuedAt: string;
  sentAt: string | null;
  deliveredAt: string | null;
  readAt: string | null;
  failedAt: string | null;
  message: {
    id: string;
    subject: string;
    priority: Priority;
    createdAt: string;
    sender: { id: string; name: string };
    requireAcknowledgement?: boolean;
    requiredAcknowledgement?: AckResponse | null;
    ackDeadlineMinutes?: number | null;
  };
  recipient: { id: string; name: string; email: string };
  attempts?: DeliveryAttempt[];
  ackStatus?: AckStatus | null;
  acknowledgedAt?: string | null;
}

export interface DeliveryAttempt {
  id: string;
  attemptNumber: number;
  channel: string;
  outcome: 'SUCCESS' | 'FAILURE';
  errorMessage: string | null;
  attemptedAt: string;
  durationMs: number;
}

export interface DeliveryPolicy {
  id: string;
  ownerId: string;
  name: string;
  description: string | null;
  conditionJson: string;
  actionJson: string;
  sortOrder: number;
  enabled: boolean;
  createdAt: string;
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

export interface OverviewData {
  totalSent: number;
  pending: number;
  failed: number;
  successRate: number | null;   // null = no delivery attempts yet, show N/A
  devicesOnline: number;
  recentDecisions: Array<{
    id: string;
    subject: string;
    recipient: string;
    priority: Priority;
    status: MessageStatus;
    channel: Channel | null;
    reason: string;
    queuedAt: string;
  }>;
}

export interface AnalyticsData {
  summary: {
    totalMessages: number;
    sentCount: number;
    confirmedDelivered: number;
    failedCount: number;
    deferredCount: number;
    immediateCount: number;
    // Attempt-based rates (null = no attempts yet, show "N/A")
    deliverySuccessRate: number | null;
    failureRate: number | null;
    acknowledgementRate: number | null;
    ackRequired: number;
    ackDone: number;
    totalAttempts: number;
    successAttempts: number;
    failAttempts: number;
    // Legacy alias kept for backward compat
    successRate: number | null;
    avgLatencyMs: number | null;
  };
  byStatus: Array<{ name: string; value: number }>;
  byChannel: Array<{ name: string; value: number }>;
  byNetworkState: Array<{ name: string; value: number }>;
  trend: Array<{ date: string; sent: number; failed: number; deferred: number }>;
  failureReasons: Array<{ reason: string; count: number }>;
}


// ── CAMD Context Trust Gate ────────────────────────────────────────────────

export type ParamKey = 'network' | 'battery' | 'location' | 'activity';
export type ParamValidity = 'VERIFIED' | 'STALE' | 'CONFLICT' | 'MISSING';
export type TrustDecision = 'USE_CONTEXT' | 'REVALIDATE' | 'IGNORE_CONTEXT';

export interface TrustParam {
  key: ParamKey;
  reportedValue: string;
  lastUpdated: string | null;
  ageMinutes: number;
  sourceReliability: number;
  freshness: number;
  consistency: number;
  quality: number;
  validity: ParamValidity;
  issues: string[];
}

export interface TrustBreakdown {
  overall: number;
  freshness: number;
  reliability: number;
  consistency: number;
  decision: TrustDecision;
  rationale: string[];
}

export interface TrustParamsResponse {
  hasContext: boolean;
  recipientId: string;
  params: Array<{
    key: ParamKey;
    reportedValue: string;
    lastUpdated: string | null;
    ageMinutes?: number;
    sourceReliability: number;
    freshness?: number;
    consistency?: number;
    quality?: number;
    validity: ParamValidity;
    issues?: string[];
  }>;
  trust?: TrustBreakdown;
}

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

export interface TrustEvaluateResponse {
  hasContext: boolean;
  note?: string;
  trust: {
    overall: number;
    freshness: number;
    reliability: number;
    consistency: number;
    decision: TrustDecision;
    thresholdsUsed: { useContext: number; conservativeDelivery: number; aggressiveChannelSwitch: number; formatAdaptation: number; quietHoursDefer: number };
    params: TrustParam[];
    rationale: string[];
  };
  recommendation: DeliveryRecommendation;
  comparison: {
    raw: { channel: string; timing: string; format: string; reason: string };
    validated: { channel: string; timing: string; format: string; reason: string };
    incorrectDecision: string | null;
    saferAlternative: string;
    rawUsesUntrusted: boolean;
  } | null;
}

export interface TrustScenario {
  key: 'A' | 'B' | 'C' | 'D';
  title: string;
  description: string;
  simulated: true;
  trust: { overall: number; freshness: number; reliability: number; consistency: number; decision: TrustDecision };
  params: TrustParam[];
  unreliableParams: string[];
  explanation: string[];
  rationale: string[];
}

export interface TrustHistoryEntry {
  id: string;
  subject: string;
  overall: number;
  freshness: number;
  reliability: number;
  consistency: number;
  decision: TrustDecision;
  createdAt: string;
}

// ── CAMD Message Assurance ──────────────────────────────────────────────────

export type AckResponse = 'RECEIVED' | 'UNDERSTOOD' | 'WILL_DO' | 'NEED_CLARIFICATION';
export type AckStatus = 'AWAITING' | 'ACKNOWLEDGED' | 'ACTION_ACCEPTED' | 'CLARIFICATION_REQUESTED';

export interface AcknowledgementRecord {
  id: string;
  messageRecipientId: string;
  response: AckResponse;
  note: string | null;
  respondedAt: string;
}

export interface AssuranceInboxItem {
  id: string;
  status: MessageStatus;
  message: {
    id: string;
    subject: string;
    body: string;
    priority: Priority;
    createdAt: string;
    requireAcknowledgement: boolean;
    requiredAcknowledgement: AckResponse | null;
    ackDeadlineMinutes: number | null;
    sender: { id: string; name: string; email: string };
  };
  requiresAck: boolean;
  requiredAcknowledgement: AckResponse | null;
  deadlineAt: string | null;
  overdue: boolean;
  awaitingAck: boolean;
  ackStatus: AckStatus | null;
  acknowledgedAt: string | null;
  queuedAt: string;
  deliveredAt: string | null;
  readAt: string | null;
}

export interface AssurancePendingItem {
  id: string;
  message: {
    id: string;
    subject: string;
    priority: Priority;
    createdAt: string;
    requiredAcknowledgement: string | null;
    ackDeadlineMinutes: number | null;
    sender: { id: string; name: string };
  };
  recipient: { id: string; name: string; email: string };
  status: MessageStatus;
  queuedAt: string;
  sentAt: string | null;
  deliveredAt: string | null;
  readAt: string | null;
  requiredAcknowledgement: AckResponse | null;
  deadlineAt: string | null;
  overdue: boolean;
  reminderAvailable: boolean;
  lastReminderAt: string | null;
}

export interface AssuranceTimelineEntry {
  at: string;
  label: string;
  detail?: string;
  kind: string;
  system: boolean;
}
