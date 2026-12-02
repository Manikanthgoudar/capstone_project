import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Send, CheckCircle2, Clock, Radio, ArrowRight, Inbox, Sparkles, Smartphone,
} from 'lucide-react';
import { LucideIcon } from 'lucide-react';
import { PageHeader } from '../components/layout/AppLayout';
import { Card } from '../components/ui/Card';
import { CardSkeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { SignalPulse } from '../components/ui/SignalPulse';
import { MessageStatusChip, PriorityChip, ChannelChip } from '../components/ui/StatusChip';
import { Button } from '../components/ui/Button';
import { apiGet } from '../api/client';
import { OverviewData } from '../types';
import { useSocket } from '../hooks/useSocket';
import { useContextSensing } from '../hooks/useContextSensing';

function StatCard({
  icon: Icon,
  label,
  value,
  accent,
  pulse,
  suffix,
}: {
        icon: LucideIcon;
  label: string;
  value: string | number;
  accent: 'teal' | 'sage' | 'amber' | 'sky';
  pulse?: boolean;
  suffix?: string;
}) {
  const bg = {
    teal: 'bg-teal-50 text-teal-600',
    sage: 'bg-sage-100 text-sage-600',
    amber: 'bg-amber-50 text-amber-600',
    sky: 'bg-sky-50 text-sky-600',
  }[accent];

  return (
    <Card hover padding="md" className="min-h-[120px]">
      <div className="flex items-start justify-between mb-3">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${bg}`}>
          <Icon size={20} strokeWidth={1.8} />
        </div>
        {pulse && <SignalPulse size={8} />}
      </div>
      <div className="font-display text-3xl font-bold text-slate-800">
        {value}
        {suffix && <span className="text-lg text-slate-400 ml-1">{suffix}</span>}
      </div>
      <div className="text-sm text-slate-500 mt-1">{label}</div>
    </Card>
  );
}

export function Overview() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const { connected } = useSocket();
  const { classified } = useContextSensing(true);

  const load = useCallback(() => {
    apiGet<OverviewData>('/analytics/overview')
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
    const iv = setInterval(load, 15_000);
    return () => clearInterval(iv);
  }, [load]);

  if (loading) {
    return (
      <div>
        <PageHeader title="Overview" subtitle="Live delivery summary" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {[...Array(4)].map((_, i) => <CardSkeleton key={i} />)}
        </div>
        <CardSkeleton />
      </div>
    );
  }

  const isEmpty = !data || (data.totalSent === 0 && data.pending === 0 && data.failed === 0);

  return (
    <div>
      <PageHeader
        title="Overview"
        subtitle="Live summary of your adaptive message delivery"
      >
        <div className="flex items-center gap-2">
          <span className={`text-xs font-medium px-2.5 py-1 rounded-full border flex items-center gap-1.5 ${
            connected ? 'bg-sage-100 text-sage-600 border-green-100' : 'bg-slate-100 text-slate-400 border-slate-200'
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full ${connected ? 'bg-sage-500 animate-pulse' : 'bg-slate-300'}`} />
            {connected ? 'Connected' : 'Reconnecting…'}
          </span>
        </div>
      </PageHeader>

      {/* Bento grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard icon={CheckCircle2} label="Messages sent" value={data?.totalSent ?? 0} accent="teal" />
        <StatCard
          icon={Sparkles}
          label="Delivery success rate (attempt-based)"
          value={data?.successRate != null ? data.successRate : 'N/A'}
          suffix={data?.successRate != null ? '%' : ''}
          accent="sage"
        />
        <StatCard icon={Clock} label="Pending / deferred" value={data?.pending ?? 0} accent="amber" />
        <StatCard
          icon={Smartphone}
          label="Devices online"
          value={data?.devicesOnline ?? 0}
          accent="sky"
          pulse={(data?.devicesOnline ?? 0) > 0}
        />
      </div>

      {/* Live context strip */}
      {classified && (
        <Card className="mb-8 !bg-gradient-to-r !from-teal-50 !to-sky-50 !border-teal-100">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <span className="text-xs font-semibold text-teal-700 uppercase tracking-wide flex items-center gap-1.5">
              <Radio size={14} />
              Your live context
            </span>
            <span className="text-sm text-slate-600">
              Network: <strong className="text-slate-800">{classified.networkState}</strong>
            </span>
            <span className="text-sm text-slate-600">
              Battery: <strong className="text-slate-800">{classified.batteryState}</strong>
            </span>
            <span className="text-sm text-slate-600">
              Activity: <strong className="text-slate-800">{classified.activityState}</strong>
            </span>
            <span className="text-sm text-slate-600">
              Time: <strong className="text-slate-800">{classified.timeWindow === 'QUIET_HOURS' ? 'Quiet hours' : 'Working hours'}</strong>
            </span>
          </div>
        </Card>
      )}

      {/* Recent decisions */}
      <div className="grid lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2" padding="none">
          <div className="p-5 border-b border-slate-100">
            <h3 className="font-display font-semibold text-slate-800">Recent decisions</h3>
            <p className="text-xs text-slate-400 mt-0.5">The engine's latest choices and their reasons.</p>
          </div>

          {isEmpty || !data?.recentDecisions?.length ? (
            <EmptyState
              icon={Inbox}
              title="No decisions yet"
              description="Send your first message and the engine's reasoning will appear here."
              action={{ label: 'Compose a message', onClick: () => (window.location.hash = '#/app/compose') }}
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {data.recentDecisions.map((d) => (
                <div key={d.id} className="p-4 hover:bg-slate-50/50 transition-colors">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="font-medium text-slate-800 text-sm truncate">{d.subject}</span>
                        <PriorityChip priority={d.priority} />
                        {d.channel && <ChannelChip channel={d.channel} />}
                        <MessageStatusChip status={d.status} />
                      </div>
                      <p className="text-xs text-slate-500 line-clamp-1">{d.reason}</p>
                    </div>
                    <span className="text-xs text-slate-400 whitespace-nowrap">
                      {new Date(d.queuedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Quick actions card */}
        <Card>
          <h3 className="font-display font-semibold text-slate-800 mb-4">Quick actions</h3>
          <div className="space-y-2.5">
            <Link to="/app/compose">
              <div className="flex items-center gap-3 p-3 rounded-xl bg-teal-50 hover:bg-teal-100 transition-colors cursor-pointer group">
                <Send size={18} className="text-teal-600" />
                <span className="text-sm font-medium text-teal-800">Compose & send</span>
                <ArrowRight size={14} className="ml-auto text-teal-400 group-hover:translate-x-1 transition-transform" />
              </div>
            </Link>
            <Link to="/app/context">
              <div className="flex items-center gap-3 p-3 rounded-xl bg-sky-50 hover:bg-sky-100 transition-colors cursor-pointer group">
                <Radio size={18} className="text-sky-600" />
                <span className="text-sm font-medium text-sky-800">View live context</span>
                <ArrowRight size={14} className="ml-auto text-sky-400 group-hover:translate-x-1 transition-transform" />
              </div>
            </Link>
            <Link to="/app/tracking">
              <div className="flex items-center gap-3 p-3 rounded-xl bg-amber-50 hover:bg-amber-100 transition-colors cursor-pointer group">
                <Clock size={18} className="text-amber-600" />
                <span className="text-sm font-medium text-amber-800">Track deliveries</span>
                <ArrowRight size={14} className="ml-auto text-amber-500 group-hover:translate-x-1 transition-transform" />
              </div>
            </Link>
            <Link to="/app/policies">
              <div className="flex items-center gap-3 p-3 rounded-xl bg-sage-100/60 hover:bg-sage-100 transition-colors cursor-pointer group">
                <Sparkles size={18} className="text-sage-600" />
                <span className="text-sm font-medium text-sage-600">Manage policies</span>
                <ArrowRight size={14} className="ml-auto text-sage-500/60 group-hover:translate-x-1 transition-transform" />
              </div>
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
