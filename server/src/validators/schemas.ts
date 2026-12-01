import { z } from 'zod';

export const signUpSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  timezone: z.string().optional().default('UTC'),
});

export const signInSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const contextSnapshotSchema = z.object({
  connectionType: z.string().nullable().optional(),
  effectiveType: z.string().nullable().optional(),
  downlink: z.number().nullable().optional(),
  rtt: z.number().int().nullable().optional(),
  saveData: z.boolean().nullable().optional(),
  batteryLevel: z.number().min(0).max(1).nullable().optional(),
  batteryCharging: z.boolean().nullable().optional(),
  latitude: z.number().nullable().optional(),
  longitude: z.number().nullable().optional(),
  speed: z.number().nullable().optional(),
  accuracy: z.number().nullable().optional(),
  pageVisibility: z.string().nullable().optional(),
  deviceType: z.string().nullable().optional(),
  isOnline: z.boolean(),
  localHour: z.number().int().min(0).max(23),
  timezone: z.string(),
});

export const sendMessageSchema = z.object({
  subject: z.string().min(1).max(200),
  body: z.string().min(1).max(5000),
  recipientIds: z.array(z.string().cuid()).default([]),
  guestEmails: z.array(z.string().email()).default([]),
  priority: z.enum(['URGENT', 'NORMAL', 'LOW']).default('NORMAL'),
  mediaUrl: z.string().url().optional(),
  // CAMD Message Assurance
  requireAcknowledgement: z.boolean().optional().default(false),
  requiredAcknowledgement: z.enum(['RECEIVED', 'UNDERSTOOD', 'WILL_DO', 'NEED_CLARIFICATION']).optional(),
  ackDeadlineMinutes: z.number().int().min(5).max(20160).optional(),
}).refine((d) => d.recipientIds.length + d.guestEmails.length > 0, {
  message: 'At least one recipient or guest email is required',
}).refine((d) => !d.requireAcknowledgement || !!d.requiredAcknowledgement, {
  message: 'A required acknowledgement response must be chosen when acknowledgement is required',
});

export const policySchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  conditionJson: z.string(),
  actionJson: z.string(),
  sortOrder: z.number().int().optional().default(0),
  enabled: z.boolean().optional().default(true),
});

export const thresholdSchema = z.object({
  key: z.enum([
    'weakNetworkRtt',
    'moderateNetworkRtt',
    'lowBatteryLevel',
    'criticalBatteryLevel',
    'quietHoursStart',
    'quietHoursEnd',
    'idleThresholdMinutes',
    'movingSpeedKmh',
  ]),
  value: z.string(),
});

export const retentionSchema = z.object({
  retentionDays: z.number().int().min(1).max(3650),
});

export const profileSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  timezone: z.string().optional(),
  currentPassword: z.string().optional(),
  newPassword: z.string().min(8).max(128).optional(),
});

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: z.string().optional(),
  channel: z.string().optional(),
  priority: z.string().optional(),
  search: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
});

export const analyticsSchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
});
