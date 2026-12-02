import React, { useState, useEffect, useCallback } from 'react';
import {
  BarChart2, TrendingUp, Calendar,
} from 'lucide-react';
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, Tooltip, XAxis, YAxis,
  CartesianGrid, ResponsiveContainer, Legend,
} from 'recharts';
import { PageHeader } from '../components/layout/AppLayout';
import { Card, CardHeader, CardTitle } from '../components/ui/Card';
import { Skeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { apiGet } from '../api/client';
import { AnalyticsData } from '../types';

const PALETTE = ['#14b8a6', '#0ea5e9', '#f59e0b', '#f43f5e', '#a855f7', '#22c55e'];

function SummaryCard({ label, value, suffix = '', sub }: { label: string; value: string | number; suffix?: string; sub?: string }) {
  return (
    <Card padding="md" className="min-h-[90px]">
      <div className="text-xs text-slate-400 font-medium uppercase tracking-wide mb-1">{label}</div>
      <div className="font-display text-3xl font-bold text-slate-800">
        {value}<span className="text-lg text-slate-400 ml-1">{suffix}</span>
      </div>
      {sub && <div className="text-xs text-slate-400 mt-1">{sub}</div>}
    </Card>
  );
}

export function Analytics() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    apiGet<AnalyticsData>(`/analytics?${params}`)
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [from, to]);

  useEffect(() => { load(); }, [load]);

  const isEmpty = !data || data.summary.totalMessages === 0;

  return (
    <div>
      <PageHeader
        title="Analytics"
        subtitle="Delivery performance computed from live database aggregates."
      >
        <div className="flex items-center gap-2">
          <Calendar size={15} className="text-slate-400" />
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="px-2 py-1.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-400"
            aria-label="From date"
          />
          <span className="text-slate-300">–</span>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="px-2 py-1.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-400"
            aria-label="To date"
          />
        </div>
      </PageHeader>

      {loading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24" />)}
          </div>
          <Skeleton className="h-56" />
        </div>
      ) : isEmpty ? (
        <EmptyState
          icon={BarChart2}
          title="No data yet"
          description="Send messages and check back here — analytics are computed from live delivery data."
        />
      ) : (
        <div className="space-y-6">
          {/* Summary row */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <SummaryCard label="Total messages" value={data!.summary.totalMessages} />
            <SummaryCard
              label="Delivery success rate"
              value={data!.summary.deliverySuccessRate != null ? data!.summary.deliverySuccessRate : 'N/A'}
              suffix={data!.summary.deliverySuccessRate != null ? '%' : ''}
              sub={
                data!.summary.totalAttempts != null
                  ? `${data!.summary.totalAttempts} attempt(s) — based on actual send attempts`
                  : 'No delivery attempts yet'
              }
            />
            <SummaryCard
              label="Confirmed delivered"
              value={data!.summary.confirmedDelivered ?? 0}
              sub={`${data!.summary.sentCount} provider-accepted (sent)`}
            />
            <SummaryCard
              label="Acknowledgement rate"
              value={data!.summary.acknowledgementRate != null ? data!.summary.acknowledgementRate : 'N/A'}
              suffix={data!.summary.acknowledgementRate != null ? '%' : ''}
              sub={
                data!.summary.ackRequired
                  ? `${data!.summary.ackDone}/${data!.summary.ackRequired} acknowledged`
                  : 'No messages required ack'
              }
            />
          </div>

          {/* Daily trend */}
          {data!.trend.length > 0 && (
            <Card padding="none">
              <div className="p-5 border-b border-slate-100">
                <CardTitle>Daily delivery trend</CardTitle>
              </div>
              <div className="p-5">
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={data!.trend} margin={{ top: 4, right: 8, bottom: 4, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
                    <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} width={28} />
                    <Tooltip
                      contentStyle={{ backgroundColor: 'white', border: '1px solid #e2e8f0', borderRadius: '12px', fontSize: '12px' }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="sent" name="Sent" fill="#14b8a6" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="deferred" name="Deferred" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="failed" name="Failed" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}

          {/* Pie charts row */}
          <div className="grid md:grid-cols-3 gap-4">
            {/* By status */}
            {data!.byStatus.length > 0 && (
              <Card padding="none">
                <div className="p-4 border-b border-slate-100">
                  <CardTitle>By status</CardTitle>
                </div>
                <div className="p-4 flex flex-col items-center">
                  <ResponsiveContainer width="100%" height={160}>
                    <PieChart>
                      <Pie data={data!.byStatus} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={60} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false} fontSize={10}>
                        {data!.byStatus.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
                      </Pie>
                      <Tooltip contentStyle={{ backgroundColor: 'white', border: '1px solid #e2e8f0', borderRadius: '12px', fontSize: '12px' }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            )}

            {/* By channel */}
            {data!.byChannel.length > 0 && (
              <Card padding="none">
                <div className="p-4 border-b border-slate-100">
                  <CardTitle>By channel</CardTitle>
                </div>
                <div className="p-4">
                  <ResponsiveContainer width="100%" height={160}>
                    <BarChart data={data!.byChannel} layout="vertical" margin={{ left: 10, right: 10 }}>
                      <XAxis type="number" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
                      <YAxis type="category" dataKey="name" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} width={50} />
                      <Tooltip contentStyle={{ backgroundColor: 'white', border: '1px solid #e2e8f0', borderRadius: '12px', fontSize: '12px' }} />
                      <Bar dataKey="value" name="Count" radius={[0, 6, 6, 0]}>
                        {data!.byChannel.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            )}

            {/* By network state */}
            {data!.byNetworkState.length > 0 && (
              <Card padding="none">
                <div className="p-4 border-b border-slate-100">
                  <CardTitle>Deliveries by network state</CardTitle>
                </div>
                <div className="p-4">
                  <ResponsiveContainer width="100%" height={160}>
                    <BarChart data={data!.byNetworkState} layout="vertical" margin={{ left: 10, right: 10 }}>
                      <XAxis type="number" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
                      <YAxis type="category" dataKey="name" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} width={60} />
                      <Tooltip contentStyle={{ backgroundColor: 'white', border: '1px solid #e2e8f0', borderRadius: '12px', fontSize: '12px' }} />
                      <Bar dataKey="value" name="Count" radius={[0, 6, 6, 0]}>
                        {data!.byNetworkState.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            )}
          </div>

          {/* Failure reasons */}
          {data!.failureReasons.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Top failure reasons</CardTitle>
              </CardHeader>
              <div className="space-y-2">
                {data!.failureReasons.map((f) => (
                  <div key={f.reason} className="flex items-center justify-between text-sm">
                    <span className="text-slate-600 truncate flex-1">{f.reason}</span>
                    <span className="font-semibold text-coral-500 ml-4">{f.count}</span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
