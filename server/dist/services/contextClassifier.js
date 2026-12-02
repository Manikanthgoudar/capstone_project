"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_THRESHOLDS = void 0;
exports.loadThresholds = loadThresholds;
exports.classifyContext = classifyContext;
exports.DEFAULT_THRESHOLDS = {
    weakNetworkRtt: 400,
    moderateNetworkRtt: 150,
    lowBatteryLevel: 0.2,
    criticalBatteryLevel: 0.05,
    quietHoursStart: 23,
    quietHoursEnd: 7,
    idleThresholdMinutes: 5,
    movingSpeedKmh: 3,
};
async function loadThresholds(prisma, userId) {
    const rows = await prisma.thresholdConfig.findMany({ where: { userId } });
    const merged = { ...exports.DEFAULT_THRESHOLDS };
    for (const row of rows) {
        const key = row.key;
        const val = parseFloat(row.value);
        if (!isNaN(val))
            merged[key] = val;
    }
    return merged;
}
function classifyContext(raw, thresholds) {
    // Network
    let networkState;
    if (!raw.isOnline) {
        networkState = 'OFFLINE';
    }
    else if (raw.effectiveType === 'slow-2g' || raw.effectiveType === '2g') {
        networkState = 'WEAK';
    }
    else if (raw.rtt != null) {
        if (raw.rtt > thresholds.weakNetworkRtt)
            networkState = 'WEAK';
        else if (raw.rtt > thresholds.moderateNetworkRtt)
            networkState = 'MODERATE';
        else
            networkState = 'STRONG';
    }
    else if (raw.downlink != null) {
        if (raw.downlink < 0.5)
            networkState = 'WEAK';
        else if (raw.downlink < 2)
            networkState = 'MODERATE';
        else
            networkState = 'STRONG';
    }
    else {
        // No network API data but online
        networkState = raw.effectiveType === '4g' ? 'STRONG' : 'MODERATE';
    }
    // Battery
    let batteryState;
    if (raw.batteryLevel == null) {
        batteryState = 'HEALTHY';
    }
    else if (raw.batteryLevel <= thresholds.criticalBatteryLevel) {
        batteryState = 'CRITICAL';
    }
    else if (raw.batteryLevel <= thresholds.lowBatteryLevel) {
        batteryState = 'LOW';
    }
    else {
        batteryState = 'HEALTHY';
    }
    // Activity
    let activityState;
    if (raw.speed != null && raw.speed * 3.6 >= thresholds.movingSpeedKmh) {
        activityState = 'MOVING';
    }
    else if (raw.speed != null) {
        activityState = 'STATIONARY';
    }
    else if (raw.pageVisibility === 'hidden') {
        activityState = 'IDLE';
    }
    else {
        activityState = 'ACTIVE';
    }
    // Time window
    const h = raw.localHour;
    const qStart = thresholds.quietHoursStart;
    const qEnd = thresholds.quietHoursEnd;
    let timeWindow;
    if (qStart > qEnd) {
        // e.g. 23:00 → 07:00 (crosses midnight)
        timeWindow = h >= qStart || h < qEnd ? 'QUIET_HOURS' : 'WORKING_HOURS';
    }
    else {
        timeWindow = h >= qStart && h < qEnd ? 'QUIET_HOURS' : 'WORKING_HOURS';
    }
    return { networkState, batteryState, activityState, timeWindow };
}
//# sourceMappingURL=contextClassifier.js.map