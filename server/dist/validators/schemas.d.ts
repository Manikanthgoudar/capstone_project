import { z } from 'zod';
export declare const signUpSchema: z.ZodObject<{
    name: z.ZodString;
    email: z.ZodString;
    password: z.ZodString;
    timezone: z.ZodDefault<z.ZodOptional<z.ZodString>>;
}, z.core.$strip>;
export declare const signInSchema: z.ZodObject<{
    email: z.ZodString;
    password: z.ZodString;
}, z.core.$strip>;
export declare const contextSnapshotSchema: z.ZodObject<{
    connectionType: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    effectiveType: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    downlink: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    rtt: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    saveData: z.ZodOptional<z.ZodNullable<z.ZodBoolean>>;
    batteryLevel: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    batteryCharging: z.ZodOptional<z.ZodNullable<z.ZodBoolean>>;
    latitude: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    longitude: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    speed: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    accuracy: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    pageVisibility: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    deviceType: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    isOnline: z.ZodBoolean;
    localHour: z.ZodNumber;
    timezone: z.ZodString;
}, z.core.$strip>;
export declare const sendMessageSchema: z.ZodObject<{
    subject: z.ZodString;
    body: z.ZodString;
    recipientIds: z.ZodDefault<z.ZodArray<z.ZodString>>;
    guestEmails: z.ZodDefault<z.ZodArray<z.ZodString>>;
    priority: z.ZodDefault<z.ZodEnum<{
        URGENT: "URGENT";
        NORMAL: "NORMAL";
        LOW: "LOW";
    }>>;
    mediaUrl: z.ZodOptional<z.ZodString>;
    requireAcknowledgement: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
    requiredAcknowledgement: z.ZodOptional<z.ZodEnum<{
        RECEIVED: "RECEIVED";
        UNDERSTOOD: "UNDERSTOOD";
        WILL_DO: "WILL_DO";
        NEED_CLARIFICATION: "NEED_CLARIFICATION";
    }>>;
    ackDeadlineMinutes: z.ZodOptional<z.ZodNumber>;
}, z.core.$strip>;
export declare const policySchema: z.ZodObject<{
    name: z.ZodString;
    description: z.ZodOptional<z.ZodString>;
    conditionJson: z.ZodString;
    actionJson: z.ZodString;
    sortOrder: z.ZodDefault<z.ZodOptional<z.ZodNumber>>;
    enabled: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
}, z.core.$strip>;
export declare const thresholdSchema: z.ZodObject<{
    key: z.ZodEnum<{
        weakNetworkRtt: "weakNetworkRtt";
        moderateNetworkRtt: "moderateNetworkRtt";
        lowBatteryLevel: "lowBatteryLevel";
        criticalBatteryLevel: "criticalBatteryLevel";
        quietHoursStart: "quietHoursStart";
        quietHoursEnd: "quietHoursEnd";
        idleThresholdMinutes: "idleThresholdMinutes";
        movingSpeedKmh: "movingSpeedKmh";
    }>;
    value: z.ZodString;
}, z.core.$strip>;
export declare const retentionSchema: z.ZodObject<{
    retentionDays: z.ZodNumber;
}, z.core.$strip>;
export declare const profileSchema: z.ZodObject<{
    name: z.ZodOptional<z.ZodString>;
    timezone: z.ZodOptional<z.ZodString>;
    currentPassword: z.ZodOptional<z.ZodString>;
    newPassword: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const paginationSchema: z.ZodObject<{
    page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    pageSize: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    status: z.ZodOptional<z.ZodString>;
    channel: z.ZodOptional<z.ZodString>;
    priority: z.ZodOptional<z.ZodString>;
    search: z.ZodOptional<z.ZodString>;
    from: z.ZodOptional<z.ZodString>;
    to: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const analyticsSchema: z.ZodObject<{
    from: z.ZodOptional<z.ZodString>;
    to: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
//# sourceMappingURL=schemas.d.ts.map