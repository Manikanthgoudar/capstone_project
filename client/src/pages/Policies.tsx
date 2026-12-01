import React, { useState, useEffect, useCallback } from 'react';
import {
  Plus, Pencil, Trash2, ToggleLeft, ToggleRight, Play, AlertCircle, ChevronDown, ChevronUp,
  ScrollText, Info, CheckCircle2,
} from 'lucide-react';
import { PageHeader } from '../components/layout/AppLayout';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { StatusChip, ChannelChip } from '../components/ui/StatusChip';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import { apiGet, apiPost, apiPut, apiDelete } from '../api/client';
import { DeliveryPolicy } from '../types';

const CONDITION_KEYS = ['networkState', 'batteryState', 'activityState', 'timeWindow', 'priority'];
const NETWORK_OPTS = ['STRONG', 'MODERATE', 'WEAK', 'OFFLINE'];
const BATTERY_OPTS = ['HEALTHY', 'LOW', 'CRITICAL'];
const ACTIVITY_OPTS = ['ACTIVE', 'IDLE', 'MOVING', 'STATIONARY'];
const TIME_OPTS = ['WORKING_HOURS', 'QUIET_HOURS'];
const PRIORITY_OPTS = ['URGENT', 'NORMAL', 'LOW'];
const CHANNEL_OPTS = ['IN_APP', 'PUSH', 'EMAIL', 'SMS'];
const TIMING_OPTS = ['IMMEDIATE', 'DEFER_NETWORK', 'DEFER_QUIET_HOURS', 'DEFER_BATTERY', 'BATCH'];
const FORMAT_OPTS = ['FULL', 'COMPACT', 'SUMMARY'];

const KEY_OPTIONS: Record<string, string[]> = {
  networkState: NETWORK_OPTS,
  batteryState: BATTERY_OPTS,
  activityState: ACTIVITY_OPTS,
  timeWindow: TIME_OPTS,
  priority: PRIORITY_OPTS,
};

interface PolicyForm {
  name: string;
  description: string;
  conditionJson: string;
  actionJson: string;
  sortOrder: number;
  enabled: boolean;
}

function emptyForm(): PolicyForm {
  return {
    name: '',
    description: '',
    conditionJson: JSON.stringify({ networkState: ['WEAK'] }),
    actionJson: JSON.stringify({ channel: 'EMAIL', timing: 'IMMEDIATE', format: 'COMPACT' }),
    sortOrder: 0,
    enabled: true,
  };
}

function PolicyEditor({
  value,
  onChange,
  error,
}: {
  value: PolicyForm;
  onChange: (f: PolicyForm) => void;
  error?: string;
}) {
  const setF = (k: keyof PolicyForm, v: PolicyForm[keyof PolicyForm]) =>
    onChange({ ...value, [k]: v });

  let condition: Record<string, string[]> = {};
  let action: Record<string, string> = {};
  try {
    condition = JSON.parse(value.conditionJson);
    action = JSON.parse(value.actionJson);
  } catch {}

  const updateCondition = (key: string, vals: string[]) => {
    const next = { ...condition };
    if (vals.length === 0) delete next[key];
    else next[key] = vals;
    setF('conditionJson', JSON.stringify(next));
  };

  const updateAction = (key: string, val: string) => {
    const next = { ...action };
    if (!val) delete next[key];
    else next[key] = val;
    setF('actionJson', JSON.stringify(next));
  };

  return (
    <div className="space-y-5">
      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Name *</label>
          <input
            type="text"
            value={value.name}
            onChange={(e) => setF('name', e.target.value)}
            required
            placeholder="e.g. Email on weak network"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-400"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Sort order (higher = first)</label>
          <input
            type="number"
            value={value.sortOrder}
            onChange={(e) => setF('sortOrder', parseInt(e.target.value) || 0)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-400"
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
        <input
          type="text"
          value={value.description}
          onChange={(e) => setF('description', e.target.value)}
          placeholder="Optional explanation"
          className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-400"
        />
      </div>

      {/* Condition builder */}
      <div>
        <label className="block text-sm font-semibold text-slate-700 mb-2">Condition (match ANY selected value per row)</label>
        <div className="rounded-xl border border-slate-200 overflow-hidden divide-y divide-slate-100">
          {CONDITION_KEYS.map((key) => (
            <div key={key} className="flex flex-wrap items-center gap-2 px-3 py-2.5 bg-white">
              <span className="text-xs font-medium text-slate-500 w-24 flex-shrink-0">{key}</span>
              <div className="flex flex-wrap gap-1.5">
                {KEY_OPTIONS[key].map((opt) => {
                  const checked = (condition[key] ?? []).includes(opt);
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() =>
                        updateCondition(
                          key,
                          checked
                            ? (condition[key] ?? []).filter((v) => v !== opt)
                            : [...(condition[key] ?? []), opt]
                        )
                      }
                      className={`px-2 py-1 rounded-lg text-xs font-medium border transition-all
                        ${checked
                          ? 'bg-teal-500 text-white border-teal-500'
                          : 'bg-slate-50 text-slate-500 border-slate-200 hover:border-teal-300'}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <p className="text-xs text-slate-400 mt-1.5">Leave all rows empty = match every context.</p>
      </div>

      {/* Action builder */}
      <div>
        <label className="block text-sm font-semibold text-slate-700 mb-2">Action (overrides built-in defaults)</label>
        <div className="grid sm:grid-cols-3 gap-3">
          {(['channel', 'timing', 'format'] as const).map((key) => {
            const opts = key === 'channel' ? CHANNEL_OPTS : key === 'timing' ? TIMING_OPTS : FORMAT_OPTS;
            return (
              <div key={key}>
                <label className="block text-xs font-medium text-slate-500 mb-1 capitalize">{key}</label>
                <select
                  value={action[key] ?? ''}
                  onChange={(e) => updateAction(key, e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-400"
                >
                  <option value="">(no override)</option>
                  {opts.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <input
          type="checkbox"
          id="enabled"
          checked={value.enabled}
          onChange={(e) => setF('enabled', e.target.checked)}
          className="w-4 h-4 rounded text-teal-500 border-slate-300 focus:ring-teal-400"
        />
        <label htmlFor="enabled" className="text-sm font-medium text-slate-700">Enabled</label>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-coral-50 border border-coral-100 text-coral-600 text-sm" role="alert">
          <AlertCircle size={15} className="flex-shrink-0" />
          {error}
        </div>
      )}
    </div>
  );
}

export function Policies() {
  const [policies, setPolicies] = useState<DeliveryPolicy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DeliveryPolicy | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [testResult, setTestResult] = useState<null | {
    matched: boolean; decision?: { channel: string; timing: string; format: string; reason: string }; context?: Record<string, string>; message?: string; hasContext: boolean;
  }>(null);
  const [testing, setTesting] = useState(false);
  const [expandedTest, setExpandedTest] = useState(false);
  const [testForm, setTestForm] = useState({ conditionJson: JSON.stringify({ networkState: ['WEAK'] }), actionJson: JSON.stringify({ channel: 'EMAIL' }) });

  const load = useCallback(() => {
    apiGet<{ policies: DeliveryPolicy[] }>('/policies')
      .then((r) => setPolicies(r.policies))
      .catch(() => setError('Failed to load policies'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const openCreate = () => { setEditing(null); setForm(emptyForm()); setFormError(''); setModalOpen(true); };
  const openEdit = (p: DeliveryPolicy) => {
    setEditing(p);
    setForm({ name: p.name, description: p.description ?? '', conditionJson: p.conditionJson, actionJson: p.actionJson, sortOrder: p.sortOrder, enabled: p.enabled });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async () => {
    setFormError('');
    if (!form.name.trim()) { setFormError('Name is required'); return; }
    try { JSON.parse(form.conditionJson); JSON.parse(form.actionJson); } catch { setFormError('JSON is invalid'); return; }

    setSaving(true);
    try {
      if (editing) {
        await apiPut(`/policies/${editing.id}`, form);
      } else {
        await apiPost('/policies', form);
      }
      setModalOpen(false);
      load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this policy?')) return;
    await apiDelete(`/policies/${id}`);
    load();
  };

  const handleToggle = async (p: DeliveryPolicy) => {
    await apiPut(`/policies/${p.id}`, { enabled: !p.enabled });
    load();
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      const r = await apiPost<typeof testResult>('/policies/test', testForm);
      setTestResult(r);
    } catch (err) {
      setTestResult(null);
    } finally {
      setTesting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Delivery Policies"
        subtitle="Rules that override the built-in adaptive decisions."
      >
        <Button leftIcon={<Plus size={16} />} onClick={openCreate}>New policy</Button>
      </PageHeader>

      {loading ? (
        <div className="space-y-3">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-20 w-full" />)}</div>
      ) : error ? (
        <div className="p-4 rounded-xl bg-coral-50 text-coral-600 text-sm">{error}</div>
      ) : policies.length === 0 ? (
        <EmptyState
          icon={ScrollText}
          title="No delivery policies yet"
          description="Create rules to override the built-in adaptive decisions — for example, always use email when network is weak."
          action={{ label: 'Create a policy', onClick: openCreate }}
        />
      ) : (
        <div className="space-y-3 mb-8">
          {policies.map((p) => (
            <Card key={p.id} padding="md">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display font-semibold text-slate-800">{p.name}</span>
                    <StatusChip label={p.enabled ? 'Active' : 'Disabled'} variant={p.enabled ? 'green' : 'slate'} dot />
                    <span className="text-xs text-slate-400">order {p.sortOrder}</span>
                  </div>
                  {p.description && <p className="text-sm text-slate-500 mt-1 truncate">{p.description}</p>}
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    <span className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2 py-0.5 text-slate-500 font-mono">
                      IF: {p.conditionJson}
                    </span>
                    <span className="text-xs bg-teal-50 border border-teal-100 rounded-lg px-2 py-0.5 text-teal-700 font-mono">
                      THEN: {p.actionJson}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button onClick={() => handleToggle(p)} aria-label={p.enabled ? 'Disable' : 'Enable'} className="text-slate-400 hover:text-teal-500 transition-colors p-1 focus:outline-none focus:ring-2 focus:ring-teal-400 rounded">
                    {p.enabled ? <ToggleRight size={22} className="text-teal-500" /> : <ToggleLeft size={22} />}
                  </button>
                  <button onClick={() => openEdit(p)} aria-label="Edit" className="p-2 rounded-lg hover:bg-slate-100 text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-400">
                    <Pencil size={15} />
                  </button>
                  <button onClick={() => handleDelete(p.id)} aria-label="Delete" className="p-2 rounded-lg hover:bg-coral-50 text-slate-400 hover:text-coral-500 focus:outline-none focus:ring-2 focus:ring-coral-300">
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Test panel */}
      <Card padding="none">
        <button
          onClick={() => setExpandedTest((v) => !v)}
          className="w-full flex items-center justify-between p-5 text-left hover:bg-slate-50 transition-colors focus:outline-none focus:ring-2 focus:ring-teal-400 rounded-2xl"
          aria-expanded={expandedTest}
        >
          <div>
            <h3 className="font-display font-semibold text-slate-800">Test a rule against your live context</h3>
            <p className="text-xs text-slate-400 mt-0.5">Paste condition and action JSON to preview what the engine would decide right now.</p>
          </div>
          {expandedTest ? <ChevronUp size={18} className="text-slate-400" /> : <ChevronDown size={18} className="text-slate-400" />}
        </button>

        {expandedTest && (
          <div className="p-5 border-t border-slate-100 space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Condition JSON</label>
                <textarea
                  value={testForm.conditionJson}
                  onChange={(e) => setTestForm((f) => ({ ...f, conditionJson: e.target.value }))}
                  rows={4}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-400 resize-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Action JSON</label>
                <textarea
                  value={testForm.actionJson}
                  onChange={(e) => setTestForm((f) => ({ ...f, actionJson: e.target.value }))}
                  rows={4}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-400 resize-none"
                />
              </div>
            </div>
            <Button leftIcon={<Play size={15} />} loading={testing} onClick={handleTest}>Evaluate rule</Button>

            {testResult && (
              <div className={`p-4 rounded-xl border text-sm ${testResult.matched ? 'bg-teal-50 border-teal-100' : 'bg-slate-50 border-slate-200'}`}>
                {!testResult.hasContext ? (
                  <div className="flex items-center gap-2 text-amber-700">
                    <Info size={14} />
                    {testResult.message}
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2 font-medium mb-2">
                      {testResult.matched ? (
                        <><CheckCircle2 size={16} className="text-teal-500" /> Rule matched your current context</>
                      ) : (
                        <><AlertCircle size={16} className="text-slate-400" /> Rule did not match your current context</>
                      )}
                    </div>
                    {testResult.context && (
                      <div className="flex flex-wrap gap-2 mb-2">
                        {Object.entries(testResult.context).map(([k, v]) => (
                          <span key={k} className="text-xs bg-white border border-slate-200 rounded-lg px-2 py-0.5">
                            <span className="text-slate-400">{k}:</span> <span className="text-slate-700 font-medium">{String(v)}</span>
                          </span>
                        ))}
                      </div>
                    )}
                    {testResult.decision && (
                      <p className="text-slate-600 italic text-xs">{testResult.decision.reason}</p>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit policy' : 'New delivery policy'} maxWidth="max-w-2xl">
        <PolicyEditor value={form} onChange={setForm} error={formError} />
        <div className="flex gap-3 mt-6">
          <Button loading={saving} onClick={handleSave} className="flex-1">{editing ? 'Save changes' : 'Create policy'}</Button>
          <Button variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button>
        </div>
      </Modal>
    </div>
  );
}
