import React, { useEffect, useState } from 'react';
import {
  Wifi, BatteryCharging, MapPin, Clock, Eye, Smartphone, Globe2,
  RefreshCw, Info,
} from 'lucide-react';
import { PageHeader } from '../components/layout/AppLayout';
import { Card } from '../components/ui/Card';
import { SignalPulse } from '../components/ui/SignalPulse';
import { NetworkStateChip, BatteryStateChip, StatusChip } from '../components/ui/StatusChip';
import { Skeleton } from '../components/ui/Skeleton';
import { useContextSensing } from '../hooks/useContextSensing';
import { useSocket } from '../hooks/useSocket';
import { apiGet } from '../api/client';
import { DeviceContext } from '../types';
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from 'recharts';

import { LucideIcon } from 'lucide-react';

function SignalRow({
  icon: Icon,
  label,
  value,
  supported = true,
  unit = '',
}: {
  icon: LucideIcon;
  label: string;
  value: string | number | boolean | null | undefined;
  supported?: boolean;
  unit?: string;
}) {
  if (!supported) {
    return (
      <div className="flex items-center justify-between py-2.5 border-b border-slate-100 last:border-0">
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Icon size={15} className="text-slate-300" />
          {label}
        </div>
        <span className="text-xs text-slate-400 italic">Not available on this device</span>
      </div>
    );
  }

  const display =
    value === null || value === undefined
      ? 'Reading…'
      : typeof value === 'boolean'
      ? value ? 'Yes' : 'No'
      : `${value}${unit}`;

  return (
    <div className="flex items-center justify-between py-2.5 border-b border-slate-100 last:border-0">
      <div className="flex items-center gap-2 text-sm text-slate-600">
        <Icon size={15} className="text-slate-400" />
        {label}
      </div>
      <span className="text-sm font-medium text-slate-800">{display}</span>
    </div>
  );
}

export function LiveContext() {
  const { signals, classified, sendSnapshot } = useContextSensing(true);
  const { connected } = useSocket();
  const [history, setHistory] = useState<DeviceContext[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  useEffect(() => {
    apiGet<{ history: DeviceContext[] }>('/context/history?limit=50')
      .then((r) => setHistory(r.history))
      .catch(() => {})
      .finally(() => setLoadingHistory(false));

    const iv = setInterval(() => {
      apiGet<{ history: DeviceContext[] }>('/context/history?limit=50')
        .then((r) => setHistory(r.history))
        .catch(() => {});
    }, 15_000);
    return () => clearInterval(iv);
  }, []);

  const trendData = history.slice(-30).map((ctx) => ({
    time: new Date(ctx.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    rtt: ctx.rtt ?? 0,
    battery: ctx.batteryLevel != null ? Math.round(ctx.batteryLevel * 100) : null,
  }));

  return (
    <div>
      <PageHeader
        title="Live Context"
        subtitle="Real-time signals from your device, classified and transmitted."
      >
        <button
          onClick={sendSnapshot}
          aria-label="Refresh signals"
          className="p-2 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-600 transition-colors focus:outline-none focus:ring-2 focus:ring-teal-400"
        >
          <RefreshCw size={16} />
        </button>
      </PageHeader>

      {/* Connection status */}
      <div className="mb-6 flex items-center gap-3 px-4 py-3 rounded-xl bg-teal-50/60 border border-teal-100">
        <SignalPulse active={connected} size={10} />
        <span className="text-sm text-teal-800 font-medium">
          {connected ? 'Live — context snapshots transmitting to server every 10 seconds' : 'Reconnecting to server…'}
        </span>
      </div>

      {/* Classified states */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
        {classified ? (
          <>
            <Card padding="sm" className="flex flex-col gap-1.5">
              <span className="text-xs text-slate-400 font-medium uppercase tracking-wide">Network</span>
              <NetworkStateChip state={classified.networkState as never} />
            </Card>
            <Card padding="sm" className="flex flex-col gap-1.5">
              <span className="text-xs text-slate-400 font-medium uppercase tracking-wide">Battery</span>
              <BatteryStateChip state={classified.batteryState as never} />
            </Card>
            <Card padding="sm" className="flex flex-col gap-1.5">
              <span className="text-xs text-slate-400 font-medium uppercase tracking-wide">Activity</span>
              <StatusChip
                label={classified.activityState}
                variant={
                  classified.activityState === 'ACTIVE' ? 'teal' :
                  classified.activityState === 'MOVING' ? 'sky' :
                  classified.activityState === 'IDLE' ? 'amber' : 'slate'
                }
                dot
              />
            </Card>
            <Card padding="sm" className="flex flex-col gap-1.5">
              <span className="text-xs text-slate-400 font-medium uppercase tracking-wide">Time window</span>
              <StatusChip
                label={classified.timeWindow === 'QUIET_HOURS' ? 'Quiet hours' : 'Working hours'}
                variant={classified.timeWindow === 'QUIET_HOURS' ? 'amber' : 'green'}
                dot
              />
            </Card>
          </>
        ) : (
          <>
            {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-16" />)}
          </>
        )}
      </div>

      <div className="grid md:grid-cols-2 gap-6 mb-8">
        {/* Network signals */}
        <Card>
          <div className="flex items-center gap-2 mb-4">
            <Wifi size={16} className="text-teal-500" />
            <h3 className="font-display font-semibold text-slate-800">Network</h3>
          </div>
          <SignalRow icon={Wifi} label="Connection type" value={signals.connectionType} supported={signals.networkSupported} />
          <SignalRow icon={Wifi} label="Effective type" value={signals.effectiveType} supported={signals.networkSupported} />
          <SignalRow icon={Wifi} label="Downlink" value={signals.downlink} supported={signals.networkSupported} unit=" Mbps" />
          <SignalRow icon={Wifi} label="Round-trip time" value={signals.rtt} supported={signals.networkSupported} unit=" ms" />
          <SignalRow icon={Wifi} label="Data saver" value={signals.saveData} supported={signals.networkSupported} />
          <SignalRow icon={Globe2} label="Online" value={signals.isOnline} supported />
        </Card>

        {/* Battery signals */}
        <Card>
          <div className="flex items-center gap-2 mb-4">
            <BatteryCharging size={16} className="text-teal-500" />
            <h3 className="font-display font-semibold text-slate-800">Battery</h3>
          </div>
          <SignalRow
            icon={BatteryCharging}
            label="Level"
            value={signals.batteryLevel != null ? Math.round(signals.batteryLevel * 100) : null}
            supported={signals.batterySupported}
            unit="%"
          />
          <SignalRow icon={BatteryCharging} label="Charging" value={signals.batteryCharging} supported={signals.batterySupported} />
        </Card>

        {/* Location signals */}
        <Card>
          <div className="flex items-center gap-2 mb-4">
            <MapPin size={16} className="text-teal-500" />
            <h3 className="font-display font-semibold text-slate-800">Location & movement</h3>
          </div>
          {signals.locationPermission === 'denied' && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 border border-amber-100 text-amber-700 text-xs mb-3">
              <Info size={14} className="flex-shrink-0 mt-0.5" />
              Location permission denied. Speed/movement detection unavailable. Grant permission in browser settings to enable.
            </div>
          )}
          {!signals.locationSupported && (
            <p className="text-xs text-slate-400 italic">Geolocation is not available on this device.</p>
          )}
          {signals.locationSupported && signals.locationPermission !== 'denied' && (
            <>
              <SignalRow icon={MapPin} label="Latitude" value={signals.latitude?.toFixed(5) ?? null} />
              <SignalRow icon={MapPin} label="Longitude" value={signals.longitude?.toFixed(5) ?? null} />
              <SignalRow icon={MapPin} label="Speed" value={signals.speed != null ? (signals.speed * 3.6).toFixed(1) : null} unit=" km/h" />
              <SignalRow icon={MapPin} label="Accuracy" value={signals.accuracy?.toFixed(0) ?? null} unit=" m" />
            </>
          )}
        </Card>

        {/* Device / time signals */}
        <Card>
          <div className="flex items-center gap-2 mb-4">
            <Smartphone size={16} className="text-teal-500" />
            <h3 className="font-display font-semibold text-slate-800">Device & time</h3>
          </div>
          <SignalRow icon={Smartphone} label="Device type" value={signals.deviceType} />
          <SignalRow icon={Eye} label="Page visibility" value={signals.pageVisibility} />
          <SignalRow icon={Clock} label="Local hour" value={signals.localHour} unit=":00" />
          <SignalRow icon={Globe2} label="Timezone" value={signals.timezone} />
        </Card>
      </div>

      {/* History chart */}
      <Card padding="none">
        <div className="p-5 border-b border-slate-100">
          <h3 className="font-display font-semibold text-slate-800">Context history</h3>
          <p className="text-xs text-slate-400 mt-0.5">RTT and battery level over recent snapshots.</p>
        </div>
        {loadingHistory ? (
          <div className="p-6"><Skeleton className="h-48" /></div>
        ) : trendData.length < 2 ? (
          <div className="p-8 text-center text-slate-400 text-sm">
            Not enough data yet — keep this page open and snapshots will accumulate.
          </div>
        ) : (
          <div className="p-5">
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={trendData} margin={{ top: 4, right: 8, bottom: 4, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} width={32} />
                <Tooltip
                  contentStyle={{ backgroundColor: 'white', border: '1px solid #e2e8f0', borderRadius: '12px', fontSize: '12px' }}
                />
                <Line
                  type="monotone"
                  dataKey="rtt"
                  stroke="#14b8a6"
                  strokeWidth={2}
                  dot={false}
                  name="RTT (ms)"
                />
                <Line
                  type="monotone"
                  dataKey="battery"
                  stroke="#f59e0b"
                  strokeWidth={2}
                  dot={false}
                  name="Battery (%)"
                  strokeDasharray="4 2"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>
    </div>
  );
}
