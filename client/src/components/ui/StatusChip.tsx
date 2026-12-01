import React from 'react';

type Variant = 'green' | 'amber' | 'coral' | 'sky' | 'slate' | 'teal';

interface StatusChipProps {
  label: string;
  variant?: Variant;
  dot?: boolean;
  size?: 'sm' | 'md';
}

const styles: Record<Variant, string> = {
  green: 'bg-sage-100 text-sage-600 border-sage-100',
  amber: 'bg-amber-50 text-amber-600 border-amber-100',
  coral: 'bg-coral-50 text-coral-600 border-coral-100',
  sky: 'bg-sky-50 text-sky-600 border-sky-100',
  slate: 'bg-slate-100 text-slate-500 border-slate-200',
  teal: 'bg-teal-50 text-teal-700 border-teal-100',
};

const dots: Record<Variant, string> = {
  green: 'bg-sage-500',
  amber: 'bg-amber-400',
  coral: 'bg-coral-400',
  sky: 'bg-sky-400',
  slate: 'bg-slate-400',
  teal: 'bg-teal-500',
};

export function StatusChip({ label, variant = 'slate', dot, size = 'sm' }: StatusChipProps) {
  return (
    <span
      className={`
        inline-flex items-center gap-1.5 font-medium rounded-full border
        ${size === 'sm' ? 'px-2.5 py-0.5 text-xs' : 'px-3 py-1 text-sm'}
        ${styles[variant]}
      `}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full ${dots[variant]}`} />}
      {label}
    </span>
  );
}

type StatusName = 'QUEUED' | 'DEFERRED' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';
type NetworkName = 'STRONG' | 'MODERATE' | 'WEAK' | 'OFFLINE';
type BatteryName = 'HEALTHY' | 'LOW' | 'CRITICAL';
type PriorityName = 'URGENT' | 'NORMAL' | 'LOW';

export function MessageStatusChip({ status }: { status: StatusName }) {
  const map: Record<StatusName, { label: string; variant: Variant }> = {
    QUEUED: { label: 'Queued', variant: 'sky' },
    DEFERRED: { label: 'Deferred', variant: 'amber' },
    SENT: { label: 'Sent', variant: 'teal' },
    DELIVERED: { label: 'Delivered', variant: 'green' },
    READ: { label: 'Read', variant: 'green' },
    FAILED: { label: 'Failed', variant: 'coral' },
  };
  const { label, variant } = map[status] ?? { label: status, variant: 'slate' as Variant };
  return <StatusChip label={label} variant={variant} dot />;
}

export function NetworkStateChip({ state }: { state: NetworkName }) {
  const map: Record<NetworkName, { label: string; variant: Variant }> = {
    STRONG: { label: 'Strong', variant: 'green' },
    MODERATE: { label: 'Moderate', variant: 'amber' },
    WEAK: { label: 'Weak', variant: 'coral' },
    OFFLINE: { label: 'Offline', variant: 'slate' },
  };
  const { label, variant } = map[state] ?? { label: state, variant: 'slate' as Variant };
  return <StatusChip label={label} variant={variant} dot />;
}

export function BatteryStateChip({ state }: { state: BatteryName }) {
  const map: Record<BatteryName, { label: string; variant: Variant }> = {
    HEALTHY: { label: 'Healthy', variant: 'green' },
    LOW: { label: 'Low', variant: 'amber' },
    CRITICAL: { label: 'Critical', variant: 'coral' },
  };
  const { label, variant } = map[state] ?? { label: state, variant: 'slate' as Variant };
  return <StatusChip label={label} variant={variant} dot />;
}

export function PriorityChip({ priority }: { priority: PriorityName }) {
  const map: Record<PriorityName, { label: string; variant: Variant }> = {
    URGENT: { label: 'Urgent', variant: 'coral' },
    NORMAL: { label: 'Normal', variant: 'sky' },
    LOW: { label: 'Low', variant: 'slate' },
  };
  const { label, variant } = map[priority] ?? { label: priority, variant: 'slate' as Variant };
  return <StatusChip label={label} variant={variant} />;
}

export function ChannelChip({ channel }: { channel: string }) {
  const map: Record<string, { label: string; variant: Variant }> = {
    IN_APP: { label: 'In-App', variant: 'teal' },
    PUSH: { label: 'Push', variant: 'sky' },
    EMAIL: { label: 'Email', variant: 'amber' },
    SMS: { label: 'SMS', variant: 'green' },
  };
  const { label, variant } = map[channel] ?? { label: channel, variant: 'slate' as Variant };
  return <StatusChip label={label} variant={variant} />;
}

// ── CAMD Message Assurance ──

type AckStatusName = 'AWAITING' | 'ACKNOWLEDGED' | 'ACTION_ACCEPTED' | 'CLARIFICATION_REQUESTED';

export function AckStatusChip({ status }: { status: AckStatusName }) {
  const map: Record<AckStatusName, { label: string; variant: Variant }> = {
    AWAITING: { label: 'Awaiting acknowledgement', variant: 'amber' },
    ACKNOWLEDGED: { label: 'Acknowledged', variant: 'green' },
    ACTION_ACCEPTED: { label: 'Action accepted', variant: 'teal' },
    CLARIFICATION_REQUESTED: { label: 'Clarification requested', variant: 'sky' },
  };
  const { label, variant } = map[status] ?? { label: status, variant: 'slate' as Variant };
  return <StatusChip label={label} variant={variant} dot />;
}

export function ResponseChip({ response }: { response: string }) {
  const map: Record<string, { label: string; variant: Variant }> = {
    RECEIVED: { label: 'Received', variant: 'green' },
    UNDERSTOOD: { label: 'Understood', variant: 'teal' },
    WILL_DO: { label: 'Will do', variant: 'sky' },
    NEED_CLARIFICATION: { label: 'Need clarification', variant: 'amber' },
  };
  const { label, variant } = map[response] ?? { label: response, variant: 'slate' as Variant };
  return <StatusChip label={label} variant={variant} />;
}

// ── CAMD Context Trust Gate ──

type ValidityName = 'VERIFIED' | 'STALE' | 'CONFLICT' | 'MISSING';

export function ValidityChip({ validity }: { validity: ValidityName }) {
  const map: Record<ValidityName, { label: string; variant: Variant }> = {
    VERIFIED: { label: 'Verified', variant: 'green' },
    STALE: { label: 'Stale', variant: 'amber' },
    CONFLICT: { label: 'Conflict', variant: 'coral' },
    MISSING: { label: 'Missing', variant: 'slate' },
  };
  const { label, variant } = map[validity] ?? { label: validity, variant: 'slate' as Variant };
  return <StatusChip label={label} variant={variant} dot />;
}

export function TrustDecisionChip({ decision }: { decision: 'USE_CONTEXT' | 'REVALIDATE' | 'IGNORE_CONTEXT' }) {
  const map: Record<string, { label: string; variant: Variant }> = {
    USE_CONTEXT: { label: 'Use context', variant: 'green' },
    REVALIDATE: { label: 'Revalidate / conservative', variant: 'amber' },
    IGNORE_CONTEXT: { label: 'Ignore context', variant: 'coral' },
  };
  const { label, variant } = map[decision] ?? { label: decision, variant: 'slate' as Variant };
  return <StatusChip label={label} variant={variant} dot />;
}
