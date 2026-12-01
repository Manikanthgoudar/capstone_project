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
  };
  recipient: { id: string; name: string; email: string };
  attempts?: DeliveryAttempt[];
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
  successRate: number;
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
    failedCount: number;
    deferredCount: number;
    immediateCount: number;
    successRate: number;
    avgLatencyMs: number | null;
  };
  byStatus: Array<{ name: string; value: number }>;
  byChannel: Array<{ name: string; value: number }>;
  byNetworkState: Array<{ name: string; value: number }>;
  trend: Array<{ date: string; sent: number; failed: number; deferred: number }>;
  failureReasons: Array<{ reason: string; count: number }>;
}
