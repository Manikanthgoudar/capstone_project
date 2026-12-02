"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.evaluateDecision = evaluateDecision;
const contextClassifier_1 = require("./contextClassifier");
const config_1 = require("../config");
function availableChannels() {
    const channels = ['IN_APP'];
    if (config_1.config.vapid.configured)
        channels.push('PUSH');
    if (config_1.config.smtp.configured)
        channels.push('EMAIL');
    if (config_1.config.twilio.configured)
        channels.push('SMS');
    return channels;
}
function bestAvailableChannel(recipientOnline) {
    const avail = availableChannels();
    if (recipientOnline && avail.includes('IN_APP'))
        return 'IN_APP';
    if (avail.includes('PUSH'))
        return 'PUSH';
    if (avail.includes('EMAIL'))
        return 'EMAIL';
    if (avail.includes('SMS'))
        return 'SMS';
    return 'IN_APP';
}
function deferUntilEndOfQuietHours(localHour, timezone, thresholds) {
    const now = new Date();
    const target = new Date(now);
    const qEnd = thresholds.quietHoursEnd;
    // Set to quietHoursEnd today, if already past it tomorrow
    if (localHour < qEnd) {
        target.setHours(qEnd, 0, 0, 0);
    }
    else {
        target.setDate(target.getDate() + 1);
        target.setHours(qEnd, 0, 0, 0);
    }
    return target;
}
function evaluateDecision(context, priority, thresholds = contextClassifier_1.DEFAULT_THRESHOLDS, customPolicies = []) {
    // --- Apply custom policies first (highest sortOrder first) ---
    for (const policy of customPolicies) {
        if (!policy.enabled)
            continue;
        try {
            const condition = JSON.parse(policy.conditionJson);
            const action = JSON.parse(policy.actionJson);
            const matches = checkCondition(condition, context, priority);
            if (matches) {
                const channel = action.channel ?? bestAvailableChannel(context.isOnline);
                const timing = action.timing ?? 'IMMEDIATE';
                const format = action.format ?? 'FULL';
                return {
                    channel,
                    timing,
                    format,
                    reason: `Policy "${policy.name}" matched: ${policy.description ?? ''}`.trim(),
                    ...(timing !== 'IMMEDIATE' && { deferUntil: computeDeferTime(timing, context.localHour, context.timezone, thresholds) }),
                };
            }
        }
        catch {
            // skip malformed policy
        }
    }
    // --- Built-in decision logic ---
    // Urgent always gets through immediately
    if (priority === 'URGENT') {
        const channel = bestAvailableChannel(context.isOnline);
        const format = context.networkState === 'WEAK' || context.batteryState === 'CRITICAL' ? 'COMPACT' : 'FULL';
        return {
            channel,
            timing: 'IMMEDIATE',
            format,
            reason: `Urgent message: sent immediately via ${channel}${format === 'COMPACT' ? ' (compact format due to constrained conditions)' : ''}.`,
        };
    }
    // Offline always defer
    if (context.networkState === 'OFFLINE') {
        const format = 'SUMMARY';
        return {
            channel: bestAvailableChannel(false),
            timing: 'DEFER_NETWORK',
            format,
            reason: 'Deferred: device is offline. Will retry when connectivity is restored.',
        };
    }
    // Quiet hours for normal and low
    if (context.timeWindow === 'QUIET_HOURS') {
        if (priority === 'NORMAL') {
            return {
                channel: bestAvailableChannel(context.isOnline),
                timing: 'DEFER_QUIET_HOURS',
                format: 'FULL',
                reason: 'Deferred: recipient is in quiet hours. Will deliver at the start of working hours.',
                deferUntil: deferUntilEndOfQuietHours(context.localHour, context.timezone, thresholds),
            };
        }
        // LOW priority: batch
        return {
            channel: bestAvailableChannel(context.isOnline),
            timing: 'BATCH',
            format: 'SUMMARY',
            reason: 'Batched: low-priority message during quiet hours. Will batch deliver at working hours.',
            deferUntil: deferUntilEndOfQuietHours(context.localHour, context.timezone, thresholds),
        };
    }
    // Weak network
    if (context.networkState === 'WEAK') {
        if (priority === 'NORMAL') {
            const channel = config_1.config.smtp.configured ? 'EMAIL' : bestAvailableChannel(context.isOnline);
            return {
                channel,
                timing: 'DEFER_NETWORK',
                format: 'COMPACT',
                reason: 'Deferred: network signal is weak. Using compact format; will retry when signal improves.',
            };
        }
        return {
            channel: bestAvailableChannel(context.isOnline),
            timing: 'BATCH',
            format: 'SUMMARY',
            reason: 'Batched: low-priority message on weak network. Will deliver when network improves.',
        };
    }
    // Battery
    if (context.batteryState === 'CRITICAL') {
        const format = 'SUMMARY';
        if (priority === 'NORMAL') {
            return {
                channel: config_1.config.smtp.configured ? 'EMAIL' : bestAvailableChannel(context.isOnline),
                timing: 'IMMEDIATE',
                format,
                reason: 'Sent with summary format: battery is critically low. Using least-power channel.',
            };
        }
        return {
            channel: bestAvailableChannel(false),
            timing: 'DEFER_BATTERY',
            format,
            reason: 'Deferred: battery critically low and message is low priority. Will retry when charging.',
        };
    }
    if (context.batteryState === 'LOW') {
        const format = priority === 'LOW' ? 'COMPACT' : 'FULL';
        return {
            channel: bestAvailableChannel(context.isOnline),
            timing: 'IMMEDIATE',
            format,
            reason: `Sent immediately with ${format.toLowerCase()} format: battery is low, minimising data use.`,
        };
    }
    // Moderate network: compact for low priority
    if (context.networkState === 'MODERATE' && priority === 'LOW') {
        return {
            channel: bestAvailableChannel(context.isOnline),
            timing: 'IMMEDIATE',
            format: 'COMPACT',
            reason: 'Sent with compact format: network is moderate and message priority is low.',
        };
    }
    // Normal happy path
    return {
        channel: bestAvailableChannel(context.isOnline),
        timing: 'IMMEDIATE',
        format: 'FULL',
        reason: 'Sent immediately: network is strong, battery healthy, within working hours.',
    };
}
function checkCondition(condition, context, priority) {
    if (condition.networkState?.length && !condition.networkState.includes(context.networkState))
        return false;
    if (condition.batteryState?.length && !condition.batteryState.includes(context.batteryState))
        return false;
    if (condition.activityState?.length && !condition.activityState.includes(context.activityState))
        return false;
    if (condition.timeWindow?.length && !condition.timeWindow.includes(context.timeWindow))
        return false;
    if (condition.priority?.length && !condition.priority.includes(priority))
        return false;
    return true;
}
function computeDeferTime(timing, localHour, timezone, thresholds) {
    if (timing === 'DEFER_QUIET_HOURS' || timing === 'BATCH') {
        return deferUntilEndOfQuietHours(localHour, timezone, thresholds);
    }
    // For network/battery deferral, just schedule 5 minutes out as initial
    const t = new Date();
    t.setMinutes(t.getMinutes() + 5);
    return t;
}
//# sourceMappingURL=decisionEngine.js.map