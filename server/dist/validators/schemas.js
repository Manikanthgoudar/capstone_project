"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.analyticsSchema = exports.paginationSchema = exports.profileSchema = exports.retentionSchema = exports.thresholdSchema = exports.policySchema = exports.sendMessageSchema = exports.contextSnapshotSchema = exports.signInSchema = exports.signUpSchema = void 0;
const zod_1 = require("zod");
exports.signUpSchema = zod_1.z.object({
    name: zod_1.z.string().min(2).max(80),
    email: zod_1.z.string().email(),
    password: zod_1.z.string().min(8).max(128),
    timezone: zod_1.z.string().optional().default('UTC'),
});
exports.signInSchema = zod_1.z.object({
    email: zod_1.z.string().email(),
    password: zod_1.z.string().min(1),
});
exports.contextSnapshotSchema = zod_1.z.object({
    connectionType: zod_1.z.string().nullable().optional(),
    effectiveType: zod_1.z.string().nullable().optional(),
    downlink: zod_1.z.number().nullable().optional(),
    rtt: zod_1.z.number().int().nullable().optional(),
    saveData: zod_1.z.boolean().nullable().optional(),
    batteryLevel: zod_1.z.number().min(0).max(1).nullable().optional(),
    batteryCharging: zod_1.z.boolean().nullable().optional(),
    latitude: zod_1.z.number().nullable().optional(),
    longitude: zod_1.z.number().nullable().optional(),
    speed: zod_1.z.number().nullable().optional(),
    accuracy: zod_1.z.number().nullable().optional(),
    pageVisibility: zod_1.z.string().nullable().optional(),
    deviceType: zod_1.z.string().nullable().optional(),
    isOnline: zod_1.z.boolean(),
    localHour: zod_1.z.number().int().min(0).max(23),
    timezone: zod_1.z.string(),
});
exports.sendMessageSchema = zod_1.z.object({
    subject: zod_1.z.string().min(1).max(200),
    body: zod_1.z.string().min(1).max(5000),
    recipientIds: zod_1.z.array(zod_1.z.string().cuid()).default([]),
    guestEmails: zod_1.z.array(zod_1.z.string().email()).default([]),
    priority: zod_1.z.enum(['URGENT', 'NORMAL', 'LOW']).default('NORMAL'),
    mediaUrl: zod_1.z.string().url().optional(),
    // CAMD Message Assurance
    requireAcknowledgement: zod_1.z.boolean().optional().default(false),
    requiredAcknowledgement: zod_1.z.enum(['RECEIVED', 'UNDERSTOOD', 'WILL_DO', 'NEED_CLARIFICATION']).optional(),
    ackDeadlineMinutes: zod_1.z.number().int().min(5).max(20160).optional(),
}).refine((d) => d.recipientIds.length + d.guestEmails.length > 0, {
    message: 'At least one recipient or guest email is required',
}).refine((d) => !d.requireAcknowledgement || !!d.requiredAcknowledgement, {
    message: 'A required acknowledgement response must be chosen when acknowledgement is required',
});
exports.policySchema = zod_1.z.object({
    name: zod_1.z.string().min(1).max(100),
    description: zod_1.z.string().max(500).optional(),
    conditionJson: zod_1.z.string(),
    actionJson: zod_1.z.string(),
    sortOrder: zod_1.z.number().int().optional().default(0),
    enabled: zod_1.z.boolean().optional().default(true),
});
exports.thresholdSchema = zod_1.z.object({
    key: zod_1.z.enum([
        'weakNetworkRtt',
        'moderateNetworkRtt',
        'lowBatteryLevel',
        'criticalBatteryLevel',
        'quietHoursStart',
        'quietHoursEnd',
        'idleThresholdMinutes',
        'movingSpeedKmh',
    ]),
    value: zod_1.z.string(),
});
exports.retentionSchema = zod_1.z.object({
    retentionDays: zod_1.z.number().int().min(1).max(3650),
});
exports.profileSchema = zod_1.z.object({
    name: zod_1.z.string().min(2).max(80).optional(),
    timezone: zod_1.z.string().optional(),
    currentPassword: zod_1.z.string().optional(),
    newPassword: zod_1.z.string().min(8).max(128).optional(),
});
exports.paginationSchema = zod_1.z.object({
    page: zod_1.z.coerce.number().int().min(1).default(1),
    pageSize: zod_1.z.coerce.number().int().min(1).max(100).default(20),
    status: zod_1.z.string().optional(),
    channel: zod_1.z.string().optional(),
    priority: zod_1.z.string().optional(),
    search: zod_1.z.string().optional(),
    from: zod_1.z.string().optional(),
    to: zod_1.z.string().optional(),
});
exports.analyticsSchema = zod_1.z.object({
    from: zod_1.z.string().optional(),
    to: zod_1.z.string().optional(),
});
//# sourceMappingURL=schemas.js.map