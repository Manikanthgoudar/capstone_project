import { evaluateDecision, Priority } from '../services/decisionEngine';
import { DEFAULT_THRESHOLDS } from '../services/contextClassifier';

type Ctx = Parameters<typeof evaluateDecision>[0];

function ctx(overrides: Partial<Ctx> = {}): Ctx {
  return {
    networkState: 'STRONG',
    batteryState: 'HEALTHY',
    activityState: 'ACTIVE',
    timeWindow: 'WORKING_HOURS',
    isOnline: true,
    localHour: 14,
    timezone: 'UTC',
    ...overrides,
  } as Ctx;
}

describe('Decision Engine', () => {
  const T = DEFAULT_THRESHOLDS;

  describe('Urgent priority', () => {
    it('delivers immediately even on weak network', () => {
      const d = evaluateDecision(ctx({ networkState: 'WEAK' }), 'URGENT', T, []);
      expect(d.timing).toBe('IMMEDIATE');
      expect(d.reason).toMatch(/urgent/i);
    });

    it('delivers immediately even offline', () => {
      const d = evaluateDecision(ctx({ networkState: 'OFFLINE' }), 'URGENT', T, []);
      expect(d.timing).toBe('IMMEDIATE');
    });

    it('delivers immediately during quiet hours', () => {
      const d = evaluateDecision(ctx({ timeWindow: 'QUIET_HOURS' }), 'URGENT', T, []);
      expect(d.timing).toBe('IMMEDIATE');
    });

    it('uses compact format when battery is critical', () => {
      const d = evaluateDecision(ctx({ batteryState: 'CRITICAL' }), 'URGENT', T, []);
      expect(d.format).toBe('COMPACT');
    });
  });

  describe('Normal priority', () => {
    it('delivers immediately with full format on good context', () => {
      const d = evaluateDecision(ctx(), 'NORMAL', T, []);
      expect(d.timing).toBe('IMMEDIATE');
      expect(d.format).toBe('FULL');
      expect(d.reason).toMatch(/strong/i);
    });

    it('defers when network is weak', () => {
      const d = evaluateDecision(ctx({ networkState: 'WEAK' }), 'NORMAL', T, []);
      expect(d.timing).toBe('DEFER_NETWORK');
      expect(d.format).toBe('COMPACT');
      expect(d.reason).toMatch(/network signal is weak/i);
    });

    it('defers during quiet hours', () => {
      const d = evaluateDecision(ctx({ timeWindow: 'QUIET_HOURS' }), 'NORMAL', T, []);
      expect(d.timing).toBe('DEFER_QUIET_HOURS');
      expect(d.format).toBe('FULL');
    });

    it('uses summary when battery critical', () => {
      const d = evaluateDecision(ctx({ batteryState: 'CRITICAL' }), 'NORMAL', T, []);
      expect(d.format).toBe('SUMMARY');
      expect(d.timing).toBe('IMMEDIATE');
    });
  });

  describe('Low priority', () => {
    it('uses compact format on moderate network', () => {
      const d = evaluateDecision(ctx({ networkState: 'MODERATE' }), 'LOW', T, []);
      expect(d.format).toBe('COMPACT');
      expect(d.timing).toBe('IMMEDIATE');
    });

    it('batches on weak network', () => {
      const d = evaluateDecision(ctx({ networkState: 'WEAK' }), 'LOW', T, []);
      expect(d.timing).toBe('BATCH');
      expect(d.format).toBe('SUMMARY');
    });

    it('batches during quiet hours', () => {
      const d = evaluateDecision(ctx({ timeWindow: 'QUIET_HOURS' }), 'LOW', T, []);
      expect(d.timing).toBe('BATCH');
    });

    it('defers when battery critical', () => {
      const d = evaluateDecision(ctx({ batteryState: 'CRITICAL' }), 'LOW', T, []);
      expect(d.timing).toBe('DEFER_BATTERY');
      expect(d.format).toBe('SUMMARY');
    });
  });

  describe('Offline', () => {
    it('defers all non-urgent messages', () => {
      const d = evaluateDecision(ctx({ networkState: 'OFFLINE', isOnline: false }), 'NORMAL', T, []);
      expect(d.timing).toBe('DEFER_NETWORK');
      expect(d.format).toBe('SUMMARY');
      expect(d.reason).toMatch(/offline/i);
    });
  });

  describe('Custom policies', () => {
    it('applies a matching policy over built-in rules', () => {
      const policy = {
        id: 'p1',
        ownerId: 'x',
        name: 'Email on weak network',
        description: 'Route to email when network weak',
        conditionJson: JSON.stringify({ networkState: ['WEAK'] }),
        actionJson: JSON.stringify({ channel: 'EMAIL', timing: 'IMMEDIATE', format: 'COMPACT' }),
        sortOrder: 10,
        enabled: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      const d = evaluateDecision(ctx({ networkState: 'WEAK' }), 'NORMAL', T, [policy as never]);
      expect(d.channel).toBe('EMAIL');
      expect(d.timing).toBe('IMMEDIATE');
      expect(d.reason).toContain('Email on weak network');
    });

    it('skips disabled policies', () => {
      const policy = {
        id: 'p2',
        ownerId: 'x',
        name: 'Disabled',
        description: null,
        conditionJson: JSON.stringify({ networkState: ['STRONG'] }),
        actionJson: JSON.stringify({ channel: 'EMAIL' }),
        sortOrder: 10,
        enabled: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      const d = evaluateDecision(ctx(), 'NORMAL', T, [policy as never]);
      expect(d.channel).toBe('IN_APP');
    });
  });

  describe('Battery low but not critical', () => {
    it('compacts low priority immediately', () => {
      const d = evaluateDecision(ctx({ batteryState: 'LOW' }), 'LOW', T, []);
      expect(d.timing).toBe('IMMEDIATE');
      expect(d.format).toBe('COMPACT');
    });

    it('sends full format for normal priority when battery low', () => {
      const d = evaluateDecision(ctx({ batteryState: 'LOW' }), 'NORMAL', T, []);
      expect(d.format).toBe('FULL');
    });
  });
});
