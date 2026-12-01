import React, { useState, useEffect } from 'react';
import {
  User, Bell, Sliders, Mail, Trash2, AlertCircle, CheckCircle2,
  Info, ChevronDown, ChevronUp, Lock, LucideIcon,
} from 'lucide-react';
import { PageHeader } from '../components/layout/AppLayout';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { StatusChip } from '../components/ui/StatusChip';
import { Skeleton } from '../components/ui/Skeleton';
import { apiGet, apiPut, apiPost } from '../api/client';
import { useAuthStore } from '../store/authStore';
import { usePushSubscription } from '../hooks/usePushSubscription';
import { Thresholds, User as UserType } from '../types';

const THRESHOLD_LABELS: Record<string, { label: string; unit: string; desc: string }> = {
  weakNetworkRtt: { label: 'Weak network RTT', unit: 'ms', desc: 'RTT above this → WEAK' },
  moderateNetworkRtt: { label: 'Moderate network RTT', unit: 'ms', desc: 'RTT above this → MODERATE' },
  lowBatteryLevel: { label: 'Low battery level', unit: '% (0–1)', desc: 'Battery below this → LOW' },
  criticalBatteryLevel: { label: 'Critical battery level', unit: '% (0–1)', desc: 'Battery below this → CRITICAL' },
  quietHoursStart: { label: 'Quiet hours start', unit: 'hour (0–23)', desc: 'Local hour that marks start of quiet hours' },
  quietHoursEnd: { label: 'Quiet hours end', unit: 'hour (0–23)', desc: 'Local hour that marks end of quiet hours' },
  idleThresholdMinutes: { label: 'Idle threshold', unit: 'min', desc: 'Minutes of inactivity before IDLE state' },
  movingSpeedKmh: { label: 'Moving speed threshold', unit: 'km/h', desc: 'Speed above this → MOVING' },
};

function Section({ title, icon: Icon, children, defaultOpen = true }: { title: string; icon: LucideIcon; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Card padding="none" className="mb-5">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between p-5 text-left hover:bg-slate-50 transition-colors focus:outline-none focus:ring-2 focus:ring-teal-400 rounded-2xl"
        aria-expanded={open}
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-teal-50 flex items-center justify-center">
            <Icon size={18} className="text-teal-600" />
          </div>
          <span className="font-display font-semibold text-slate-800">{title}</span>
        </div>
        {open ? <ChevronUp size={16} className="text-slate-400" /> : <ChevronDown size={16} className="text-slate-400" />}
      </button>
      {open && <div className="border-t border-slate-100 p-5">{children}</div>}
    </Card>
  );
}

function Alert({ type, children }: { type: 'success' | 'error' | 'info'; children: React.ReactNode }) {
  const styles = {
    success: 'bg-sage-100/70 border-sage-100 text-sage-600',
    error: 'bg-coral-50 border-coral-100 text-coral-600',
    info: 'bg-sky-50 border-sky-100 text-sky-700',
  };
  const Icon = type === 'success' ? CheckCircle2 : type === 'error' ? AlertCircle : Info;
  return (
    <div className={`flex items-start gap-2 p-3 rounded-xl border text-sm ${styles[type]}`} role={type === 'error' ? 'alert' : undefined}>
      <Icon size={15} className="flex-shrink-0 mt-0.5" />
      <span>{children}</span>
    </div>
  );
}

export function Settings() {
  const { user, setAuth, clearAuth } = useAuthStore();
  const push = usePushSubscription();

  // Profile
  const [profile, setProfile] = useState({ name: user?.name ?? '', timezone: user?.timezone ?? 'UTC' });
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' });
  const [profileMsg, setProfileMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  // Thresholds
  const [thresholds, setThresholds] = useState<Thresholds | null>(null);
  const [thresholdsDraft, setThresholdsDraft] = useState<Thresholds | null>(null);
  const [savingThresholds, setSavingThresholds] = useState(false);
  const [thresholdMsg, setThresholdMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Retention
  const [retention, setRetention] = useState(365);
  const [savingRetention, setSavingRetention] = useState(false);
  const [retentionMsg, setRetentionMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Channels
  const [channels, setChannels] = useState<Record<string, { available: boolean; configured: boolean }>>({});

  useEffect(() => {
    apiGet<{ thresholds: Thresholds }>('/settings/thresholds').then((r) => {
      setThresholds(r.thresholds);
      setThresholdsDraft(r.thresholds);
    }).catch(() => {});

    apiGet<{ retentionDays: number }>('/settings/retention').then((r) => {
      setRetention(r.retentionDays);
    }).catch(() => {});

    apiGet<{ channels: Record<string, { available: boolean; configured: boolean }> }>('/settings/channels').then((r) => {
      setChannels(r.channels);
    }).catch(() => {});
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg(null);
    try {
      const res = await apiPut<{ user: UserType }>('/settings/profile', {
        ...profile,
        ...(passwords.newPassword ? passwords : {}),
      });
      setAuth(localStorage.getItem('camd_token')!, res.user);
      setPasswordsState({ currentPassword: '', newPassword: '' });
      setProfileMsg({ type: 'success', text: 'Profile updated successfully.' });
    } catch (err) {
      setProfileMsg({ type: 'error', text: err instanceof Error ? err.message : 'Failed to save' });
    } finally {
      setSavingProfile(false);
    }
  };

  const setPasswordsState = setPasswords;

  const handleSaveThresholds = async () => {
    if (!thresholdsDraft) return;
    setSavingThresholds(true);
    setThresholdMsg(null);
    try {
      const entries = Object.entries(thresholdsDraft).map(([key, value]) => ({ key, value: String(value) }));
      await apiPut('/settings/thresholds/bulk', entries);
      setThresholds(thresholdsDraft);
      setThresholdMsg({ type: 'success', text: 'Classification thresholds saved.' });
    } catch (err) {
      setThresholdMsg({ type: 'error', text: err instanceof Error ? err.message : 'Failed to save' });
    } finally {
      setSavingThresholds(false);
    }
  };

  const handleSaveRetention = async () => {
    setSavingRetention(true);
    setRetentionMsg(null);
    try {
      await apiPut('/settings/retention', { retentionDays: retention });
      setRetentionMsg({ type: 'success', text: 'Retention setting saved.' });
    } catch (err) {
      setRetentionMsg({ type: 'error', text: err instanceof Error ? err.message : 'Failed to save' });
    } finally {
      setSavingRetention(false);
    }
  };

  const handleApplyRetention = async () => {
    if (!confirm(`Delete all data older than ${retention} days?`)) return;
    try {
      const res = await apiPost<{ deletedContexts: number; deletedMessages: number }>('/settings/apply-retention', {});
      setRetentionMsg({ type: 'success', text: `Deleted ${res.deletedContexts} context snapshots and ${res.deletedMessages} message records.` });
    } catch (err) {
      setRetentionMsg({ type: 'error', text: 'Failed to apply retention' });
    }
  };

  const handleDeleteAccount = async () => {
    if (!confirm('This will permanently delete your account and all associated data. This cannot be undone. Continue?')) return;
    try {
      await fetch('/api/settings/account', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${localStorage.getItem('camd_token')}` },
      });
      clearAuth();
      window.location.href = '/';
    } catch {}
  };

  return (
    <div>
      <PageHeader title="Settings" subtitle="Configure your profile, notifications, delivery rules and data management." />

      {/* Profile */}
      <Section title="Profile" icon={User}>
        <form onSubmit={handleSaveProfile} className="space-y-4" noValidate>
          {profileMsg && <Alert type={profileMsg.type}>{profileMsg.text}</Alert>}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Name</label>
              <input type="text" value={profile.name} onChange={(e) => setProfile((f) => ({ ...f, name: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
              <input type="email" value={user?.email ?? ''} disabled
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-100 text-sm text-slate-400 cursor-not-allowed" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Timezone</label>
              <input type="text" value={profile.timezone} onChange={(e) => setProfile((f) => ({ ...f, timezone: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400" />
            </div>
          </div>
          <div className="border-t border-slate-100 pt-4">
            <h4 className="text-sm font-medium text-slate-700 flex items-center gap-2 mb-3"><Lock size={14} /> Change password</h4>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Current password</label>
                <input type="password" value={passwords.currentPassword} onChange={(e) => setPasswords((f) => ({ ...f, currentPassword: e.target.value }))}
                  placeholder="Leave blank to keep current"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400" />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">New password</label>
                <input type="password" value={passwords.newPassword} onChange={(e) => setPasswords((f) => ({ ...f, newPassword: e.target.value }))}
                  placeholder="Min 8 characters"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400" />
              </div>
            </div>
          </div>
          <Button type="submit" loading={savingProfile}>Save profile</Button>
        </form>
      </Section>

      {/* Push notifications */}
      <Section title="Push notifications" icon={Bell}>
        {!push.supported ? (
          <Alert type="info">Web Push is not supported in this browser.</Alert>
        ) : push.vapidConfigured === false ? (
          <Alert type="info">
            Push notifications are not configured on the server. Generate VAPID keys and add them to your .env file — see the README for instructions.
          </Alert>
        ) : push.vapidConfigured === null ? (
          <Skeleton className="h-12" />
        ) : (
          <div className="space-y-4">
            {push.error && <Alert type="error">{push.error}</Alert>}
            <div className="flex items-center justify-between p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div>
                <div className="text-sm font-medium text-slate-700">Push subscription</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {push.permission === 'denied'
                    ? 'Permission was denied. Please allow notifications in your browser settings.'
                    : push.subscribed
                    ? 'Active — this device will receive push notifications.'
                    : 'Not subscribed — click below to enable.'}
                </div>
              </div>
              <StatusChip
                label={push.subscribed ? 'Active' : push.permission === 'denied' ? 'Denied' : 'Inactive'}
                variant={push.subscribed ? 'green' : push.permission === 'denied' ? 'coral' : 'slate'}
                dot
              />
            </div>
            {!push.subscribed && push.permission !== 'denied' && (
              <Button onClick={push.subscribe}>Enable push notifications</Button>
            )}
            {push.subscribed && (
              <Button variant="ghost" onClick={push.unsubscribe}>Disable push notifications</Button>
            )}
          </div>
        )}
      </Section>

      {/* Channel setup */}
      <Section title="Channel setup" icon={Mail} defaultOpen={false}>
        <div className="space-y-3">
          <Alert type="info">
            Channel credentials are configured via environment variables on the server.
            Restart the server after updating your .env file.
          </Alert>
          {Object.entries({
            'In-App (WebSocket)': channels.inApp,
            'Web Push': channels.push,
            'Email (SMTP)': channels.email,
            'SMS (Twilio)': channels.sms,
          }).map(([label, status]) => (
            <div key={label} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-sm font-medium text-slate-700">{label}</span>
              {!status ? (
                <Skeleton className="h-5 w-16" />
              ) : (
                <StatusChip
                  label={status.configured ? 'Configured' : 'Not configured'}
                  variant={status.configured ? 'green' : 'slate'}
                  dot
                />
              )}
            </div>
          ))}
        </div>
      </Section>

      {/* Classification thresholds */}
      <Section title="Classification thresholds" icon={Sliders} defaultOpen={false}>
        {!thresholdsDraft ? (
          <div className="space-y-3">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
        ) : (
          <div className="space-y-4">
            {thresholdMsg && <Alert type={thresholdMsg.type}>{thresholdMsg.text}</Alert>}
            <div className="grid sm:grid-cols-2 gap-4">
              {Object.entries(THRESHOLD_LABELS).map(([key, meta]) => (
                <div key={key}>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {meta.label} <span className="text-slate-400">({meta.unit})</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={(thresholdsDraft as unknown as Record<string, number>)[key]}
                    onChange={(e) => setThresholdsDraft((d) => d ? { ...d, [key]: parseFloat(e.target.value) } : d)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                  />
                  <p className="text-xs text-slate-400 mt-0.5">{meta.desc}</p>
                </div>
              ))}
            </div>
            <Button loading={savingThresholds} onClick={handleSaveThresholds}>Save thresholds</Button>
          </div>
        )}
      </Section>

      {/* Data retention */}
      <Section title="Data retention" icon={Trash2} defaultOpen={false}>
        <div className="space-y-4">
          {retentionMsg && <Alert type={retentionMsg.type}>{retentionMsg.text}</Alert>}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Keep data for (days)</label>
            <input
              type="number"
              min={1}
              max={3650}
              value={retention}
              onChange={(e) => setRetention(parseInt(e.target.value) || 365)}
              className="w-40 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <Button loading={savingRetention} onClick={handleSaveRetention}>Save setting</Button>
            <Button variant="outline" onClick={handleApplyRetention}>Apply now (delete old data)</Button>
          </div>
        </div>
      </Section>

      {/* Delete account */}
      <Section title="Danger zone" icon={Trash2} defaultOpen={false}>
        <div className="space-y-4">
          <Alert type="error">
            Deleting your account permanently removes all your messages, context data, policies and settings. This cannot be reversed.
          </Alert>
          <Button variant="danger" onClick={handleDeleteAccount}>Delete my account</Button>
        </div>
      </Section>
    </div>
  );
}
