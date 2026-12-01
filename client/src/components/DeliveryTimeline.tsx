import React from 'react';
import { Check, Clock, AlertCircle, Mail, Inbox, Eye } from 'lucide-react';
import { MessageStatus } from '../types';

interface TimelineStep {
  status: MessageStatus;
  label: string;
  timestamp: string | null;
  active: boolean;
  failed?: boolean;
}

const STATUS_ORDER: MessageStatus[] = ['QUEUED', 'DEFERRED', 'SENT', 'DELIVERED', 'READ'];

function statusIcon(step: TimelineStep) {
  if (step.failed) return <AlertCircle size={14} className="text-coral-500" />;
  if (step.active) return <Check size={14} className="text-white" />;
  return null;
}

export function DeliveryTimeline({
  currentStatus,
  timestamps,
  decisionReason,
}: {
  currentStatus: MessageStatus;
  timestamps: {
    queuedAt?: string | null;
    sentAt?: string | null;
    deliveredAt?: string | null;
    readAt?: string | null;
    failedAt?: string | null;
  };
  decisionReason?: string;
}) {
  const isFailed = currentStatus === 'FAILED';
  const isDeferred = currentStatus === 'DEFERRED';

  const steps: TimelineStep[] = [
    { status: 'QUEUED', label: 'Queued', timestamp: timestamps.queuedAt ?? null, active: true, failed: false },
    {
      status: 'DEFERRED',
      label: 'Deferred',
      timestamp: null,
      active: isDeferred,
      failed: false,
    },
    {
      status: 'SENT',
      label: 'Sent',
      timestamp: timestamps.sentAt ?? null,
      active: ['SENT', 'DELIVERED', 'READ'].includes(currentStatus),
      failed: isFailed,
    },
    {
      status: 'DELIVERED',
      label: 'Delivered',
      timestamp: timestamps.deliveredAt ?? null,
      active: ['DELIVERED', 'READ'].includes(currentStatus),
      failed: false,
    },
    {
      status: 'READ',
      label: 'Read',
      timestamp: timestamps.readAt ?? null,
      active: currentStatus === 'READ',
      failed: false,
    },
  ];

  const relevantSteps = isDeferred
    ? steps
    : steps.filter((s) => s.status !== 'DEFERRED');

  return (
    <div className="space-y-1">
      {decisionReason && (
        <p className="text-xs text-slate-500 italic mb-3 p-2.5 bg-slate-50 rounded-lg">
          "{decisionReason}"
        </p>
      )}
      <div className="flex items-start gap-0">
        {relevantSteps.map((step, i) => (
          <div key={step.status} className="flex flex-col items-center flex-1">
            <div className="flex items-center w-full">
              {/* Line before */}
              <div
                className={`h-0.5 flex-1 ${i === 0 ? 'opacity-0' : step.active ? 'bg-teal-400' : 'bg-slate-200'}`}
              />
              {/* Dot */}
              <div
                className={`
                  w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-bold border-2
                  ${step.failed
                    ? 'bg-coral-50 border-coral-300'
                    : step.active
                    ? 'bg-teal-500 border-teal-500 text-white'
                    : 'bg-white border-slate-200 text-slate-300'}
                `}
              >
                {step.active ? (
                  <Check size={12} strokeWidth={3} />
                ) : step.failed ? (
                  <AlertCircle size={12} className="text-coral-400" />
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-200" />
                )}
              </div>
              {/* Line after */}
              <div
                className={`h-0.5 flex-1 ${i === relevantSteps.length - 1 ? 'opacity-0' : step.active ? 'bg-teal-400' : 'bg-slate-200'}`}
              />
            </div>
            <span className={`text-xs mt-1.5 text-center ${step.active ? 'text-teal-600 font-medium' : 'text-slate-400'}`}>
              {step.label}
            </span>
            {step.timestamp && (
              <span className="text-[10px] text-slate-400 mt-0.5 text-center">
                {new Date(step.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
