"use strict";
// CAMD Context Trust Gate — deterministic context-validation engine.
// Verifies quality and reliability of recipient context information BEFORE
// adaptive delivery policies use it. Pure conditional logic, no ML, no external APIs.
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_TRUST_THRESHOLDS = exports.TRUST_WEIGHTS = exports.DEFAULT_SOURCE_RELIABILITY = exports.PARAM_HALF_LIFE_MIN = exports.PARAM_KEYS = void 0;
exports.evaluateTrust = evaluateTrust;
exports.recommendDelivery = recommendDelivery;
exports.sanitizeContextForDecision = sanitizeContextForDecision;
exports.buildBundleFromHistory = buildBundleFromHistory;
exports.runScenarios = runScenarios;
const contextClassifier_1 = require("./contextClassifier");
exports.PARAM_KEYS = ['network', 'battery', 'location', 'activity'];
/** How quickly (minutes) each parameter's reading decays to half confidence. */
exports.PARAM_HALF_LIFE_MIN = {
    network: 10,
    battery: 15,
    location: 30,
    activity: 5,
};
/** Default source reliability per parameter (browser API provenance). */
exports.DEFAULT_SOURCE_RELIABILITY = {
    network: 0.9, // Network Information API
    battery: 0.85, // Battery Status API
    location: 0.95, // Geolocation API
    activity: 0.75, // heuristics (visibility + motion sensors)
};
exports.TRUST_WEIGHTS = { freshness: 0.4, reliability: 0.3, consistency: 0.3 };
// Confidence thresholds are configurable per delivery action.
exports.DEFAULT_TRUST_THRESHOLDS = {
    useContext: 0.8,
    conservativeDelivery: 0.5,
    aggressiveChannelSwitch: 0.85,
    formatAdaptation: 0.7,
    quietHoursDefer: 0.8,
};
// ─────────────────────────────────────────────────────────────────────────────
// Scoring helpers
// ─────────────────────────────────────────────────────────────────────────────
const clamp01 = (v) => Math.max(0, Math.min(1, v));
/** Freshness decays exponentially: 1 at age 0, 0.5 at the param's half-life, → 0. */
function freshnessScore(ageMinutes, halfLifeMin) {
    if (ageMinutes <= 0)
        return 1;
    return clamp01(Math.pow(2, -ageMinutes / halfLifeMin));
}
function ageMinutes(since, now) {
    return Math.max(0, (now.getTime() - since.getTime()) / 60000);
}
// ─────────────────────────────────────────────────────────────────────────────
// Consistency: do related context indicators contradict each other?
// ─────────────────────────────────────────────────────────────────────────────
function networkConsistency(e, t) {
    const issues = [];
    if (!e.available)
        return { score: 0, issues: ['No network information reported.'] };
    let score = 1;
    const looksExcellent = e.effectiveType === '4g';
    const poorLatency = (e.rtt ?? 0) > t.weakNetworkRtt;
    const poorThroughput = (e.downlink ?? Infinity) < 0.7;
    if (looksExcellent && (poorLatency || poorThroughput)) {
        score = 0.2;
        issues.push(`Network indicator reports "Excellent" (${e.effectiveType}), but measured latency ` +
            `(${e.rtt ?? 'n/a'} ms) and throughput (${e.downlink ?? 'n/a'} Mbps) indicate poor quality — contradiction.`);
    }
    else if (poorLatency) {
        score = 0.6;
        issues.push('Measured RTT is above the weak-network threshold; reported state may be optimistic.');
    }
    else if (e.rtt == null && e.downlink == null) {
        score = 0.7;
        issues.push('No latency or throughput measurements available to corroborate the network state.');
    }
    if (e.isOnline === false && looksExcellent) {
        score = Math.min(score, 0.1);
        issues.push('Device reports offline while connection type claims 4G — direct contradiction.');
    }
    return { score: clamp01(score), issues };
}
function batteryConsistency(e) {
    if (!e.available)
        return { score: 0, issues: ['No battery information reported.'] };
    const issues = [];
    let score = 1;
    if ((e.batteryLevel ?? 1) <= 0.1 && e.batteryCharging === false) {
        score = 0.65;
        issues.push('Battery is critically low and not charging; reading is plausible but the device may die before delivery completes.');
    }
    if (e.batteryCharging === true && (e.batteryLevel ?? 1) <= 0.1 && (e.batteryStableSnapshots ?? 0) >= 3) {
        score = Math.min(score, 0.5);
        issues.push(`Device claims charging, but level has stayed ~${Math.round((e.batteryLevel ?? 0) * 100)}% across ${e.batteryStableSnapshots} snapshots — sensor data suspect.`);
    }
    if (e.batteryCharging === true && (e.batteryLevel ?? 0) >= 0.95) {
        score = Math.min(score, 0.85);
        issues.push('Battery reported fully charged while still plugged in — minor staleness signal.');
    }
    return { score: clamp01(score), issues };
}
function locationConsistency(e, activity) {
    if (!e.available)
        return { score: 0, issues: ['No location information reported.'] };
    const issues = [];
    let score = 1;
    if ((e.accuracy ?? 0) > 100) {
        score = Math.min(score, 0.7);
        issues.push(`Location accuracy is poor (${Math.round(e.accuracy ?? 0)} m radius).`);
    }
    const locAge = (e.locationFreshAt?.getTime() ?? 0);
    const actAge = (activity.lastUpdated?.getTime() ?? 0);
    if (e.locationFreshAt && activity.available && actAge > locAge + 30 * 60000) {
        // activity data is much NEWER than location data
        const locationOlderMin = Math.round((actAge - locAge) / 60000);
        score = Math.min(score, 0.3);
        issues.push(`Location fix is ${locationOlderMin} min older than the device-activity snapshot; activity indicates ` +
            `"${activity.activityReported ?? 'a different state'}" which conflicts with the stale location state.`);
    }
    return { score: clamp01(score), issues };
}
function activityConsistency(e) {
    if (!e.available)
        return { score: 0, issues: ['No device-activity information reported.'] };
    const issues = [];
    let score = 1;
    if (e.pageVisibility === 'hidden' && e.activityReported === 'ACTIVE') {
        score = 0.4;
        issues.push('Page visibility is "hidden" while activity state claims "ACTIVE" — contradiction.');
    }
    if (e.speed == null && e.pageVisibility == null) {
        score = Math.min(score, 0.6);
        issues.push('Activity inferred without motion or visibility data — low corroboration.');
    }
    return { score: clamp01(score), issues };
}
// ─────────────────────────────────────────────────────────────────────────────
// Core evaluation
// ─────────────────────────────────────────────────────────────────────────────
function evaluateTrust(bundle, thresholds = contextClassifier_1.DEFAULT_THRESHOLDS, trustThresholds = exports.DEFAULT_TRUST_THRESHOLDS, reliabilityOverrides = {}, now = new Date()) {
    const rel = { ...exports.DEFAULT_SOURCE_RELIABILITY, ...reliabilityOverrides };
    const build = (key, e) => {
        const age = ageMinutes(e.lastUpdated, now);
        const fresh = e.available ? freshnessScore(age, exports.PARAM_HALF_LIFE_MIN[key]) : 0;
        let cons;
        switch (key) {
            case 'network':
                cons = networkConsistency(e, thresholds);
                break;
            case 'battery':
                cons = batteryConsistency(e);
                break;
            case 'location':
                cons = locationConsistency(e, bundle.activity);
                break;
            case 'activity':
                cons = activityConsistency(e);
                break;
        }
        const reliability = e.available ? clamp01(rel[key]) : 0;
        const quality = clamp01(exports.TRUST_WEIGHTS.freshness * fresh +
            exports.TRUST_WEIGHTS.reliability * reliability +
            exports.TRUST_WEIGHTS.consistency * cons.score);
        let validity;
        if (!e.available)
            validity = 'MISSING';
        else if (cons.score < 0.5)
            validity = 'CONFLICT';
        else if (fresh < 0.5)
            validity = 'STALE';
        else
            validity = 'VERIFIED';
        const issues = [...cons.issues];
        if (e.available && fresh < 0.5) {
            issues.push(`Reading is ${Math.round(age)} min old — freshness below 50%; treat as stale and revalidate.`);
        }
        if (!e.available)
            issues.push('Context parameter is missing; it will be ignored by adaptive decisions.');
        return {
            key,
            reportedValue: e.available ? e.reportedValue : '—',
            lastUpdated: e.lastUpdated,
            ageMinutes: e.available ? age : -1,
            sourceReliability: reliability,
            freshness: fresh,
            consistency: cons.score,
            quality,
            validity,
            issues,
        };
    };
    const params = [
        build('network', bundle.network),
        build('battery', bundle.battery),
        build('location', bundle.location),
        build('activity', bundle.activity),
    ];
    const pool = params; // missing parameters contribute zero scores to the aggregate
    const avg = (f) => clamp01(pool.reduce((s, p) => s + f(p), 0) / pool.length);
    const freshness = avg((p) => p.freshness);
    const reliability = avg((p) => p.sourceReliability);
    const consistency = avg((p) => p.consistency);
    let overall = clamp01(exports.TRUST_WEIGHTS.freshness * freshness +
        exports.TRUST_WEIGHTS.reliability * reliability +
        exports.TRUST_WEIGHTS.consistency * consistency);
    // Guard rails: "use context" requires every parameter to be VERIFIED.
    // A hard contradiction caps trust below the use-context threshold;
    // a stale (but consistent) reading caps it just below the threshold too.
    const hasConflict = params.some((p) => p.validity === 'CONFLICT');
    const hasStaleOrMissing = params.some((p) => p.validity === 'STALE' || p.validity === 'MISSING');
    const allVerified = params.every((p) => p.validity === 'VERIFIED');
    if (hasConflict)
        overall = Math.min(overall, 0.74);
    else if (hasStaleOrMissing)
        overall = Math.min(overall, 0.79);
    let decision;
    if (overall >= trustThresholds.useContext)
        decision = 'USE_CONTEXT';
    else if (overall >= trustThresholds.conservativeDelivery)
        decision = 'REVALIDATE';
    else
        decision = 'IGNORE_CONTEXT';
    const rationale = [];
    rationale.push(`Trust Score = 0.4 × Freshness (${freshness.toFixed(2)}) + 0.3 × Reliability (${reliability.toFixed(2)}) + 0.3 × Consistency (${consistency.toFixed(2)}) = ${overall.toFixed(2)}.`);
    const rejected = params.filter((p) => p.validity === 'CONFLICT' || p.validity === 'MISSING');
    const stale = params.filter((p) => p.validity === 'STALE');
    if (rejected.length) {
        rationale.push(`Unreliable parameters: ${rejected.map((p) => `${p.key} (${p.validity.toLowerCase()})`).join(', ')} — excluded from adaptive decisions.`);
    }
    if (!allVerified) {
        rationale.push(hasConflict
            ? 'A hard contradiction exists in at least one parameter, so overall trust is capped below the 0.80 use-context threshold.'
            : 'At least one parameter is stale or missing, so overall trust is capped below the 0.80 use-context threshold.');
    }
    if (stale.length) {
        rationale.push(`Stale parameters: ${stale.map((p) => p.key).join(', ')} — revalidate before relying on them.`);
    }
    if (decision === 'USE_CONTEXT') {
        rationale.push('Trust ≥ 0.80 — context is trusted and may drive adaptive delivery policies.');
    }
    else if (decision === 'REVALIDATE') {
        rationale.push('Trust 0.50–0.79 — revalidate context or apply a conservative delivery strategy.');
    }
    else {
        rationale.push('Trust < 0.50 — unreliable context ignored; fall back to a conservative default strategy.');
    }
    return {
        overall, freshness, reliability, consistency, params, decision,
        thresholdsUsed: trustThresholds,
        rationale,
    };
}
function recommendDelivery(trust, priority) {
    const t = trust.thresholdsUsed;
    const o = trust.overall;
    // Critical (urgent) messages must never be deferred solely because of uncertain context.
    const criticalNeverDeferred = priority === 'URGENT';
    let action;
    if (o >= t.useContext)
        action = 'USE_ADAPTIVE';
    else if (o >= t.conservativeDelivery)
        action = 'CONSERVATIVE';
    else
        action = 'CONSERVATIVE_FALLBACK';
    const explanation = [];
    if (criticalNeverDeferred) {
        explanation.push('Message is URGENT: it is delivered immediately regardless of context trust; uncertain context may only affect format (compact/summary), never timing.');
    }
    if (action === 'USE_ADAPTIVE') {
        explanation.push(`Trust ${o.toFixed(2)} ≥ ${t.useContext}: adaptive delivery policies may use this context.`);
    }
    else if (action === 'CONSERVATIVE') {
        explanation.push(`Trust ${o.toFixed(2)} is between ${t.conservativeDelivery} and ${t.useContext}: no aggressive decisions from this context. ` +
            'Delivery proceeds conservatively (in-app/full-content where possible) and the context is revalidated.');
    }
    else {
        explanation.push(`Trust ${o.toFixed(2)} < ${t.conservativeDelivery}: context is ignored for adaptive decisions. ` +
            'A conservative default strategy is used and the context is re-requested from the device.');
    }
    return {
        action,
        adaptiveAllowed: action === 'USE_ADAPTIVE' && !criticalNeverDeferred,
        channelSwitchAllowed: o >= t.aggressiveChannelSwitch,
        formatAdaptationAllowed: o >= t.formatAdaptation,
        quietHoursDeferAllowed: o >= t.quietHoursDefer,
        criticalNeverDeferred,
        revalidateWhen: 'Newer context data arrives (device posts a fresh snapshot or the stale parameter is re-sampled).',
        explanation,
    };
}
/** Neutral, safe context to feed the existing decision engine when trust is low. */
function sanitizeContextForDecision(trust) {
    const state = (key, fallback) => {
        const p = trust.params.find((x) => x.key === key);
        return p.validity === 'VERIFIED' ? p.reportedValue : fallback;
    };
    return {
        networkState: state('network', 'MODERATE'),
        batteryState: state('battery', 'HEALTHY'),
        activityState: state('activity', 'ACTIVE'),
    };
}
/** The most recent row in history where the given probe returned a different value. */
function lastChangeAt(history, // ascending
probe) {
    const latest = history[history.length - 1];
    const val = probe(latest);
    for (let i = history.length - 1; i >= 0; i--) {
        if (JSON.stringify(probe(history[i])) !== JSON.stringify(val)) {
            return history[i + 1]?.timestamp ?? history[i].timestamp;
        }
    }
    return history[0]?.timestamp ?? latest.timestamp;
}
function buildBundleFromHistory(history) {
    const latest = history[history.length - 1];
    const now = new Date();
    const netLast = lastChangeAt(history, (r) => [r.effectiveType, r.rtt, r.downlink, r.isOnline]);
    const batLast = lastChangeAt(history, (r) => [r.batteryLevel, r.batteryCharging]);
    const locLast = lastChangeAt(history, (r) => [r.latitude, r.longitude, r.speed]);
    const actLast = lastChangeAt(history, (r) => [r.pageVisibility, r.localHour]);
    // how many consecutive snapshots the battery has stayed roughly the same while charging
    let batteryStable = 0;
    for (let i = history.length - 1; i >= 0; i--) {
        const r = history[i];
        if (r.batteryCharging === true &&
            latest.batteryCharging === true &&
            r.batteryLevel != null && latest.batteryLevel != null &&
            Math.abs(r.batteryLevel - latest.batteryLevel) < 0.02)
            batteryStable++;
        else
            break;
    }
    const netValue = !latest.isOnline
        ? 'OFFLINE'
        : latest.effectiveType === '4g'
            ? 'Excellent (4G)'
            : latest.effectiveType === '3g'
                ? 'Moderate (3G)'
                : latest.effectiveType
                    ? `Weak (${latest.effectiveType})`
                    : `Online (RTT ${latest.rtt ?? '?'} ms)`;
    return {
        network: {
            available: true,
            lastUpdated: netLast,
            reportedValue: netValue,
            effectiveType: latest.effectiveType,
            rtt: latest.rtt,
            downlink: latest.downlink,
            isOnline: latest.isOnline,
        },
        battery: {
            available: latest.batteryLevel != null,
            lastUpdated: batLast,
            reportedValue: latest.batteryLevel != null
                ? `${Math.round(latest.batteryLevel * 100)}%${latest.batteryCharging ? ' (charging)' : ''}`
                : '—',
            batteryLevel: latest.batteryLevel,
            batteryCharging: latest.batteryCharging,
            batteryStableSnapshots: batteryStable,
        },
        location: {
            available: latest.latitude != null && latest.longitude != null,
            lastUpdated: locLast,
            reportedValue: latest.latitude != null
                ? `${latest.latitude.toFixed(3)}, ${latest.longitude?.toFixed(3)}`
                : '—',
            lat: latest.latitude,
            lng: latest.longitude,
            accuracy: latest.accuracy,
            locationFreshAt: locLast,
        },
        activity: {
            available: latest.pageVisibility != null || latest.speed != null,
            lastUpdated: actLast,
            reportedValue: latest.speed != null && latest.speed * 3.6 >= 3
                ? 'MOVING'
                : latest.pageVisibility === 'visible'
                    ? 'ACTIVE (visible)'
                    : latest.pageVisibility === 'hidden'
                        ? 'IDLE (hidden)'
                        : 'STATIONARY',
            speed: latest.speed,
            pageVisibility: latest.pageVisibility,
            activityReported: latest.pageVisibility === 'visible' ? 'ACTIVE' : latest.pageVisibility === 'hidden' ? 'IDLE' : 'STATIONARY',
            activityFreshAt: actLast,
        },
    };
}
const minutesAgo = (m, now) => new Date(now.getTime() - m * 60000);
function runScenarios(thresholds = contextClassifier_1.DEFAULT_THRESHOLDS, now = new Date()) {
    const results = [];
    // Scenario A: network says Excellent, but latency & packet loss are poor.
    {
        const bundle = {
            network: {
                available: true, lastUpdated: minutesAgo(1, now), reportedValue: 'Excellent (4G)',
                effectiveType: '4g', rtt: 820, downlink: 0.35, isOnline: true,
            },
            battery: { available: true, lastUpdated: minutesAgo(2, now), reportedValue: '78%', batteryLevel: 0.78, batteryCharging: false, batteryStableSnapshots: 1 },
            location: { available: true, lastUpdated: minutesAgo(4, now), reportedValue: '12.971, 77.594', lat: 12.971, lng: 77.594, accuracy: 25, locationFreshAt: minutesAgo(4, now) },
            activity: { available: true, lastUpdated: minutesAgo(1, now), reportedValue: 'ACTIVE (visible)', pageVisibility: 'visible', speed: 0, activityReported: 'ACTIVE', activityFreshAt: minutesAgo(1, now) },
        };
        const trust = evaluateTrust(bundle, thresholds);
        results.push({
            key: 'A',
            title: 'Network indicator contradiction',
            description: 'Network indicator says "Excellent", but measured latency (820 ms) and throughput (0.35 Mbps) are poor.',
            simulated: true,
            trust,
            unreliableParams: ['network'],
            explanation: [
                'NETWORK is unreliable: the connection-type indicator (4G) contradicts the measured RTT and downlink values.',
                'Raw context alone would have classified the network as STRONG and chosen a rich-media immediate delivery; the contradiction is caught before it misleads the policy engine.',
            ],
        });
    }
    // Scenario B: battery says 8%, but its timestamp is outdated.
    {
        const bundle = {
            network: { available: true, lastUpdated: minutesAgo(2, now), reportedValue: 'Excellent (4G)', effectiveType: '4g', rtt: 90, downlink: 8, isOnline: true },
            battery: { available: true, lastUpdated: minutesAgo(95, now), reportedValue: '8% (charging)', batteryLevel: 0.08, batteryCharging: true, batteryStableSnapshots: 4 },
            location: { available: true, lastUpdated: minutesAgo(3, now), reportedValue: '12.971, 77.594', lat: 12.971, lng: 77.594, accuracy: 20, locationFreshAt: minutesAgo(3, now) },
            activity: { available: true, lastUpdated: minutesAgo(2, now), reportedValue: 'ACTIVE (visible)', pageVisibility: 'visible', speed: 0, activityReported: 'ACTIVE', activityFreshAt: minutesAgo(2, now) },
        };
        const trust = evaluateTrust(bundle, thresholds);
        results.push({
            key: 'B',
            title: 'Stale battery reading',
            description: 'Battery data reports 8% (charging), but the reading is 95 minutes old and unchanged across 4 snapshots.',
            simulated: true,
            trust,
            unreliableParams: ['battery'],
            explanation: [
                'BATTERY is unreliable: the 8% reading is 95 minutes old and has not changed across snapshots while supposedly charging — it is stale and possibly no longer true.',
                'Using it raw would wrongly defer or summarise messages; the Trust Gate marks it stale and revalidates before any battery-based decision.',
            ],
        });
    }
    // Scenario C: location is old and conflicts with current device context.
    {
        const bundle = {
            network: { available: true, lastUpdated: minutesAgo(2, now), reportedValue: 'Moderate (3G)', effectiveType: '3g', rtt: 210, downlink: 1.2, isOnline: true },
            battery: { available: true, lastUpdated: minutesAgo(6, now), reportedValue: '55%', batteryLevel: 0.55, batteryCharging: false, batteryStableSnapshots: 1 },
            location: { available: true, lastUpdated: minutesAgo(80, now), reportedValue: 'Office campus', lat: 12.971, lng: 77.594, accuracy: 60, locationFreshAt: minutesAgo(80, now) },
            activity: { available: true, lastUpdated: minutesAgo(1, now), reportedValue: 'IDLE (hidden) at new site', pageVisibility: 'hidden', speed: 0.2, activityReported: 'IDLE', activityFreshAt: minutesAgo(1, now) },
        };
        const trust = evaluateTrust(bundle, thresholds);
        results.push({
            key: 'C',
            title: 'Location vs. device-context conflict',
            description: 'Location fix is 80 minutes old ("Office campus"), while a much newer activity snapshot shows the device idle at a different state.',
            simulated: true,
            trust,
            unreliableParams: ['location'],
            explanation: [
                'LOCATION is unreliable: the fix is 80 minutes old and contradicted by a much fresher device-activity snapshot.',
                'Raw context would apply location-based policies (e.g. do-not-disturb zones) to a place the recipient has likely left.',
            ],
        });
    }
    // Scenario D: some context information is missing.
    {
        const bundle = {
            network: { available: true, lastUpdated: minutesAgo(3, now), reportedValue: 'Moderate (3G)', effectiveType: '3g', rtt: 180, downlink: 1.5, isOnline: true },
            battery: { available: false, lastUpdated: now, reportedValue: '—' },
            location: { available: false, lastUpdated: now, reportedValue: '—' },
            activity: { available: false, lastUpdated: now, reportedValue: '—' },
        };
        const trust = evaluateTrust(bundle, thresholds);
        results.push({
            key: 'D',
            title: 'Missing context parameters',
            description: 'Battery, location and device-activity information were never reported by the device.',
            simulated: true,
            trust,
            unreliableParams: ['battery', 'location', 'activity'],
            explanation: [
                'BATTERY, LOCATION and ACTIVITY are missing: the device never reported them, so reliability is zero and they are excluded from adaptive decisions.',
                'Missing parameters never block delivery — a conservative default strategy is used and the missing values are requested from the device.',
            ],
        });
    }
    return results;
}
//# sourceMappingURL=trustEngine.js.map