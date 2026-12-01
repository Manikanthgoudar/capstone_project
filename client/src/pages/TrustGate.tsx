import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck, ShieldAlert, RefreshCw, GitCompareArrows, Info, AlertTriangle,
  Wifi, BatteryMedium, MapPin, Activity, Beaker, History, Gauge, Clock,
} from 'lucide-react';
import { PageHeader } from '../components/layout/AppLayout';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';
import { ValidityChip, TrustDecisionChip } from '../components/ui/StatusChip';
import { apiGet, apiPut } from '../api/client';
import {
  TrustParamsResponse, TrustEvaluateResponse, TrustScenario, TrustHistoryEntry, ParamKey,
} from '../types';

const PARAM_META: Record<ParamKey, { label: string; icon: typeof Wifi }> = {
  network: { label: 'Network quality', icon: Wifi },
  battery: { label: 'Battery percentage', icon: BatteryMedium },
  location: { label: 'Location state', icon: MapPin },
  activity: { label: 'Device activity', icon: Activity },
};

function pct(v: number | undefined | null) {
  if (v == null || isNaN(v)) return '—';
  return `${Math.round(v * 100)}%`;
}

function ageLabel(ageMinutes: number) {
  if (ageMinutes < 0) return 'no data';
  if (ageMinutes < 1) return 'just now';
  if (ageMinutes < 60) return `${Math.round(ageMinutes)} min ago`;
  return `${Math.round(ageMinutes / 60)} h ago`;
}

function ScoreGauge({ value }: { value: number }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, value || 0));
  const color = clamped >= 0.8 ? '#0d9488' : clamped >= 0.5 ? '#f59e0b' : '#f43f5e';
  return (
    <svg width="140" height="140" viewBox="0 0 140 140" role="img" aria-label={`Trust score ${Math.round(clamped * 100)}%`}>
      <circle cx="70" cy="70" r={r} fill="none" stroke="#e2e8f0" strokeWidth="11" />
      <circle
        cx="70" cy="70" r={r} fill="none" stroke={color} strokeWidth="11" strokeLinecap="round"
        strokeDasharray={`${c * clamped} ${c}`} transform="rotate(-90 70 70)"
      />
      <text x="70" y="66" textAnchor="middle" fontSize="26" fontWeight="700" fill="#1e293b">
        {(clamped).toFixed(2)}
      </text>
      <text x="70" y="88" textAnchor="middle" fontSize="11" fill="#94a3b8">trust score</text>
    </svg>
  );
}

function ScoreBar({ label, value }: { label: string; value: number | undefined }) {
  const v = Math.max(0, Math.min(1, value ?? 0));
  const color = v >= 0.8 ? 'bg-teal-500' : v >= 0.5 ? 'bg-amber-400' : 'bg-coral-400';
  return (
    <div>
      <div className="flex justify-between text-xs mb-1">
        <span className="text-slate-500">{label}</span>
        <span className="font-medium text-slate-700">{(v).toFixed(2)}</span>
      </div>
      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
        <div className={`h-full rounded-full ${color} transition-all`} style={{ width: `${v * 100}%` }} />
      </div>
    </div>
  );
}

interface UserOption { id: string; name: string; email: string; }

export function TrustGate() {
  const [recipients, setRecipients] = useState<UserOption[]>([]);
  const [recipientId, setRecipientId] = useState('');
  const [priority, setPriority] = useState<'URGENT' | 'NORMAL' | 'LOW'>('NORMAL');

  const [params, setParams] = useState<TrustParamsResponse | null>(null);
  const [evaluation, setEvaluation] = useState<TrustEvaluateResponse | null>(null);
  const [scenarios, setScenarios] = useState<TrustScenario[] | null>(null);
  const [history, setHistory] = useState<TrustHistoryEntry[]>([]);
  const [sources, setSources] = useState<Record<string, number> | null>(null);

  const [loading, setLoading] = useState(true);
  const [evaluating, setEvaluating] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [showComparison, setShowComparison] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiGet<{ users: UserOption[] }>('/messages/users').then((r) => setRecipients(r.users)).catch(() => {});
    apiGet<{ scenarios: TrustScenario[]; simulated: boolean }>('/trust/scenarios').then((r) => setScenarios(r.scenarios)).catch(() => {});
    apiGet<{ history: TrustHistoryEntry[] }>('/trust/history').then((r) => setHistory(r.history)).catch(() => {});
    apiGet<{ sources: Record<string, number> }>('/trust/sources').then((r) => setSources(r.sources)).catch(() => {});
  }, []);

  const loadParams = useCallback(() => {
    if (!recipientId) return;
    setLoading(true);
    apiGet<TrustParamsResponse>(`/trust/params?recipientId=${recipientId}`)
      .then(setParams)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load context inputs'))
      .finally(() => setLoading(false));
  }, [recipientId]);

  useEffect(() => {
    if (recipientId) loadParams();
  }, [recipientId, loadParams]);

  const runEvaluate = useCallback(async () => {
    if (!recipientId) return;
    setEvaluating(true);
    setError('');
    setShowComparison(false);
    try {
      const data = await apiGet<TrustEvaluateResponse>(
        `/trust/evaluate?recipientId=${recipientId}&priority=${priority}`
      );
      setEvaluation(data);
      apiGet<{ history: TrustHistoryEntry[] }>('/trust/history')
        .then((r) => setHistory(r.history)).catch(() => {});
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Evaluation failed');
    } finally {
      setEvaluating(false);
    }
  }, [recipientId, priority]);

  const compareDecisions = async () => {
    if (!evaluation) await runEvaluate();
    setComparing(true);
    // The comparison payload is part of the evaluation response.
    setTimeout(() => { setComparing(false); setShowComparison(true); }, 150);
  };

  const saveSources = async (next: Record<string, number>) => {
    setSources(next);
    await apiPut('/trust/sources', { sources: next }).catch(() => {});
  };

  const verifiedCount = params?.params.filter((p) => p.validity === 'VERIFIED').length ?? 0;
  const rejectedCount = params?.params.filter((p) => p.validity === 'CONFLICT' || p.validity === 'MISSING').length ?? 0;
  const conflictParams = params?.params.filter((p) => p.validity === 'CONFLICT') ?? [];

  return (
    <div>
      <PageHeader
        title="Context Trust Gate"
        subtitle="Validates the quality and reliability of recipient context before adaptive delivery policies use it."
      >
        <Button variant="outline" size="sm" leftIcon={<RefreshCw size={14} />} onClick={loadParams} disabled={!recipientId}>
          Refresh context
        </Button>
      </PageHeader>

      {/* Recipient + priority selector */}
      <Card padding="md" className="mb-5">
        <div className="flex flex-wrap gap-4 items-end">
          <div className="flex-1 min-w-56">
            <label htmlFor="trust-recipient" className="block text-xs font-medium text-slate-500 mb-1.5">Evaluate recipient</label>
            <select
              id="trust-recipient"
              value={recipientId}
              onChange={(e) => setRecipientId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-400"
            >
              <option value="">Choose a recipient…</option>
              {recipients.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.email})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1.5">Message priority</label>
            <div className="flex gap-1.5">
              {(['URGENT', 'NORMAL', 'LOW'] as const).map((p) => (
                <button
                  key={p}
                  onClick={() => setPriority(p)}
                  className={`px-3 py-2 rounded-xl text-xs font-medium border transition-all ${
                    priority === p ? 'bg-teal-500 text-white border-teal-500' : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
          <Button onClick={runEvaluate} loading={evaluating} disabled={!recipientId} leftIcon={<Gauge size={15} />}>
            Evaluate trust
          </Button>
          <Button variant="outline" onClick={compareDecisions} loading={comparing} disabled={!recipientId} leftIcon={<GitCompareArrows size={15} />}>
            Compare Decisions
          </Button>
        </div>
        {error && <p className="mt-3 text-sm text-coral-600">{error}</p>}
      </Card>

      {!recipientId ? (
        <Card padding="md">
          <div className="text-center py-10">
            <div className="w-14 h-14 rounded-2xl bg-teal-50 flex items-center justify-center mx-auto mb-3">
              <ShieldCheck size={26} className="text-teal-500" />
            </div>
            <h3 className="font-display font-semibold text-slate-700 mb-1">Select a recipient to open the Trust Gate</h3>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              The gate inspects the recipient's reported context — network, battery, location and device activity —
              and scores its freshness, source reliability and cross-indicator consistency before any adaptive decision uses it.
            </p>
          </div>
        </Card>
      ) : (
        <div className="space-y-5">
          {/* Overall dashboard */}
          <div className="grid lg:grid-cols-3 gap-5">
            <Card padding="md" className="flex flex-col items-center justify-center">
              {loading ? <Skeleton className="w-36 h-36 rounded-full" /> : (
                <>
                  <ScoreGauge value={evaluation?.trust.overall ?? params?.trust?.overall ?? 0} />
                  <div className="mt-2">
                    {evaluation || params?.trust ? (
                      <TrustDecisionChip decision={(evaluation?.trust ?? params!.trust!).decision} />
                    ) : null}
                  </div>
                  <p className="mt-2 text-[11px] text-slate-400 text-center max-w-[220px]">
                    Trust = 0.4 × Freshness + 0.3 × Reliability + 0.3 × Consistency
                  </p>
                </>
              )}
            </Card>

            <Card padding="md" className="lg:col-span-2">
              <h3 className="font-display font-semibold text-slate-700 text-sm mb-4 flex items-center gap-2">
                <Gauge size={15} className="text-teal-500" /> Context quality components
              </h3>
              <div className="grid sm:grid-cols-3 gap-4">
                <ScoreBar label="Freshness (decays with age)" value={evaluation?.trust.freshness ?? params?.trust?.freshness} />
                <ScoreBar label="Reliability (configured sources)" value={evaluation?.trust.reliability ?? params?.trust?.reliability} />
                <ScoreBar label="Consistency (cross-indicator)" value={evaluation?.trust.consistency ?? params?.trust?.consistency} />
              </div>

              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div className="p-3 rounded-xl bg-sage-50 border border-sage-100">
                  <div className="text-lg font-bold text-sage-600">{verifiedCount}</div>
                  <div className="text-[11px] text-sage-600/80">Verified inputs</div>
                </div>
                <div className="p-3 rounded-xl bg-coral-50 border border-coral-100">
                  <div className="text-lg font-bold text-coral-500">{rejectedCount}</div>
                  <div className="text-[11px] text-coral-500/80">Rejected inputs</div>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-100">
                  <div className="text-lg font-bold text-amber-600">{params?.params.filter((p) => p.validity === 'STALE').length ?? 0}</div>
                  <div className="text-[11px] text-amber-600/80">Stale inputs</div>
                </div>
                <div className="p-3 rounded-xl bg-sky-50 border border-sky-100">
                  <div className="text-lg font-bold text-sky-600">{params?.hasContext ? 'Yes' : 'No'}</div>
                  <div className="text-[11px] text-sky-600/80">Context recorded</div>
                </div>
              </div>
            </Card>
          </div>

          {/* Conflict warnings */}
          {conflictParams.length > 0 && (
            <div className="p-4 rounded-xl bg-coral-50 border border-coral-100">
              <div className="flex items-center gap-2 mb-2">
                <AlertTriangle size={16} className="text-coral-500" />
                <span className="text-sm font-semibold text-coral-700">Context conflict warnings</span>
              </div>
              <ul className="space-y-1.5">
                {conflictParams.flatMap((p) =>
                  (p.issues ?? []).map((issue, i) => (
                    <li key={`${p.key}-${i}`} className="text-xs text-coral-600 flex gap-2">
                      <span className="font-semibold uppercase">{p.key}:</span> {issue}
                    </li>
                  ))
                )}
              </ul>
            </div>
          )}

          {/* Context inputs table */}
          <Card padding="none">
            <div className="p-4 border-b border-slate-100">
              <h3 className="font-display font-semibold text-slate-700 text-sm">Context inputs &amp; validation status</h3>
              <p className="text-xs text-slate-400 mt-0.5">Reported values come from the recipient's device snapshots; live context data is shown as reported by the client.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px]">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/50">
                    {['Parameter', 'Reported value', 'Last updated', 'Freshness', 'Source reliability', 'Quality', 'Status'].map((h) => (
                      <th key={h} scope="col" className="px-4 py-2.5 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wide">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading
                    ? [...Array(4)].map((_, i) => (
                        <tr key={i}>{[...Array(7)].map((__, j) => <td key={j} className="px-4 py-3"><Skeleton className="h-4 w-20" /></td>)}</tr>
                      ))
                    : params?.params.map((p) => {
                        const Icon = PARAM_META[p.key].icon;
                        const q = p.quality ?? 0;
                        return (
                          <tr key={p.key} className="hover:bg-slate-50/50">
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
                                <Icon size={15} className="text-teal-500" />
                                {PARAM_META[p.key].label}
                              </div>
                              {p.issues && p.issues.length > 0 && (
                                <ul className="mt-1 ml-6 space-y-0.5">
                                  {p.issues.map((iss, i) => (
                                    <li key={i} className="text-[11px] text-slate-400 max-w-md">{iss}</li>
                                  ))}
                                </ul>
                              )}
                            </td>
                            <td className="px-4 py-3 text-sm text-slate-700">{p.reportedValue}</td>
                            <td className="px-4 py-3">
                              <div className="text-xs text-slate-600">{p.lastUpdated ? new Date(p.lastUpdated).toLocaleString([], { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'}</div>
                              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                                <Clock size={10} /> {p.ageMinutes != null ? ageLabel(p.ageMinutes) : 'no data'}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-sm text-slate-700">{pct(p.freshness)}</td>
                            <td className="px-4 py-3 text-sm text-slate-700">{pct(p.sourceReliability)}</td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <div className="w-20 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                  <div className={`h-full rounded-full ${q >= 0.8 ? 'bg-teal-500' : q >= 0.5 ? 'bg-amber-400' : 'bg-coral-400'}`} style={{ width: `${q * 100}%` }} />
                                </div>
                                <span className="text-xs font-medium text-slate-600">{(q).toFixed(2)}</span>
                              </div>
                            </td>
                            <td className="px-4 py-3"><ValidityChip validity={p.validity} /></td>
                          </tr>
                        );
                      })}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Recommendation + explanation timeline */}
          {evaluation && (
            <div className="grid lg:grid-cols-2 gap-5">
              <Card padding="md">
                <h3 className="font-display font-semibold text-slate-700 text-sm mb-3 flex items-center gap-2">
                  <ShieldCheck size={15} className="text-teal-500" /> Recommended delivery decision
                </h3>
                <div className="p-3 rounded-xl bg-teal-50 border border-teal-100 mb-3">
                  <span className="text-sm font-bold text-teal-800">
                    {evaluation.recommendation.action === 'USE_ADAPTIVE'
                      ? 'Use adaptive delivery policies'
                      : evaluation.recommendation.action === 'CONSERVATIVE'
                      ? 'Conservative delivery + revalidate'
                      : 'Conservative fallback (ignore context)'}
                  </span>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-600">
                  {evaluation.recommendation.explanation.map((e, i) => (
                    <li key={i} className="flex gap-2"><ShieldCheck size={12} className="text-teal-400 mt-0.5 flex-shrink-0" />{e}</li>
                  ))}
                </ul>
                <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                  <div className={`p-2 rounded-lg border ${evaluation.recommendation.channelSwitchAllowed ? 'bg-sage-50 border-sage-100 text-sage-700' : 'bg-slate-50 border-slate-200 text-slate-400'}`}>
                    Channel switch allowed
                  </div>
                  <div className={`p-2 rounded-lg border ${evaluation.recommendation.formatAdaptationAllowed ? 'bg-sage-50 border-sage-100 text-sage-700' : 'bg-slate-50 border-slate-200 text-slate-400'}`}>
                    Format adaptation allowed
                  </div>
                  <div className={`p-2 rounded-lg border ${evaluation.recommendation.quietHoursDeferAllowed ? 'bg-sage-50 border-sage-100 text-sage-700' : 'bg-slate-50 border-slate-200 text-slate-400'}`}>
                    Quiet-hours deferral allowed
                  </div>
                  <div className="p-2 rounded-lg border bg-coral-50 border-coral-100 text-coral-600">
                    Critical messages never deferred
                  </div>
                </div>
                <p className="mt-3 text-[11px] text-slate-400 flex gap-1.5">
                  <Info size={12} className="flex-shrink-0 mt-0.5" />
                  Revalidation happens automatically when {evaluation.recommendation.revalidateWhen.toLowerCase()}
                </p>
              </Card>

              <Card padding="md">
                <h3 className="font-display font-semibold text-slate-700 text-sm mb-3 flex items-center gap-2">
                  <History size={15} className="text-teal-500" /> Decision explanation timeline
                </h3>
                <ol className="relative border-l-2 border-teal-100 ml-3 space-y-4">
                  {evaluation.trust.rationale.map((r, i) => (
                    <li key={i} className="ml-4">
                      <span className="absolute -left-[9px] w-4 h-4 rounded-full bg-teal-500 border-2 border-white" style={{ marginTop: '2px' }} />
                      <p className="text-xs text-slate-600 leading-relaxed">{r}</p>
                    </li>
                  ))}
                  {evaluation.recommendation.explanation.map((e, i) => (
                    <li key={`r${i}`} className="ml-4">
                      <span className="absolute -left-[9px] w-4 h-4 rounded-full bg-sky-500 border-2 border-white" style={{ marginTop: '2px' }} />
                      <p className="text-xs text-slate-600 leading-relaxed">{e}</p>
                    </li>
                  ))}
                </ol>
              </Card>
            </div>
          )}

          {/* Compare Decisions */}
          {showComparison && evaluation?.comparison && (
            <Card padding="md">
              <h3 className="font-display font-semibold text-slate-700 text-sm mb-4 flex items-center gap-2">
                <GitCompareArrows size={15} className="text-teal-500" /> Decision comparison — raw vs. validated context
              </h3>
              <div className="grid md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-coral-50/60 border border-coral-100">
                  <h4 className="text-xs font-semibold text-coral-700 uppercase mb-2">Decision using raw context</h4>
                  <p className="text-sm text-slate-700">
                    <strong>{evaluation.comparison.raw.timing.replace(/_/g, ' ')}</strong> via {evaluation.comparison.raw.channel}, format {evaluation.comparison.raw.format}
                  </p>
                  <p className="text-xs text-slate-500 mt-1 italic">{evaluation.comparison.raw.reason}</p>
                  {evaluation.comparison.rawUsesUntrusted && (
                    <p className="text-[11px] text-coral-600 mt-2">⚠ Based on parameters the Trust Gate did not verify.</p>
                  )}
                </div>
                <div className="p-4 rounded-xl bg-sage-50/60 border border-sage-100">
                  <h4 className="text-xs font-semibold text-sage-700 uppercase mb-2">Decision using validated context</h4>
                  <p className="text-sm text-slate-700">
                    <strong>{evaluation.comparison.validated.timing.replace(/_/g, ' ')}</strong> via {evaluation.comparison.validated.channel}, format {evaluation.comparison.validated.format}
                  </p>
                  <p className="text-xs text-slate-500 mt-1 italic">{evaluation.comparison.validated.reason}</p>
                </div>
              </div>
              {evaluation.comparison.incorrectDecision && (
                <div className="mt-4 p-3 rounded-xl bg-red-50 border border-red-100 text-sm text-red-700 flex gap-2">
                  <AlertTriangle size={15} className="flex-shrink-0 mt-0.5" />
                  <span><strong>Incorrect decision identified:</strong> {evaluation.comparison.incorrectDecision}</span>
                </div>
              )}
              <div className="mt-3 p-3 rounded-xl bg-teal-50 border border-teal-100 text-sm text-teal-800 flex gap-2">
                <ShieldCheck size={15} className="flex-shrink-0 mt-0.5" />
                <span><strong>Safer alternative selected:</strong> {evaluation.comparison.saferAlternative}</span>
              </div>
            </Card>
          )}

          {/* Source reliability configuration */}
          {sources && (
            <Card padding="md">
              <h3 className="font-display font-semibold text-slate-700 text-sm mb-3">Source reliability configuration</h3>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {(Object.keys(PARAM_META) as ParamKey[]).map((k) => (
                  <div key={k}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-500">{PARAM_META[k].label}</span>
                      <span className="font-medium text-slate-700">{pct(sources[k] ?? 0)}</span>
                    </div>
                    <input
                      type="range" min={0} max={100} step={5}
                      value={Math.round((sources[k] ?? 0) * 100)}
                      onChange={(e) => saveSources({ ...sources, [k]: Number(e.target.value) / 100 })}
                      className="w-full accent-teal-500"
                      aria-label={`${PARAM_META[k].label} source reliability`}
                    />
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-slate-400 mt-2">Reliability reflects how much you trust the source reporting each parameter. It feeds directly into the 0.3-weighted reliability term.</p>
            </Card>
          )}

          {/* Validation history */}
          {history.length > 0 && (
            <Card padding="none">
              <div className="p-4 border-b border-slate-100">
                <h3 className="font-display font-semibold text-slate-700 text-sm">Persisted validation outcomes</h3>
              </div>
              <div className="divide-y divide-slate-100">
                {history.slice(0, 8).map((h) => (
                  <div key={h.id} className="flex items-center gap-4 px-4 py-2.5 text-xs">
                    <span className="w-36 text-slate-400">{new Date(h.createdAt).toLocaleString([], { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
                    <span className="flex-1 truncate text-slate-600">{h.subject}</span>
                    <span className={`font-bold ${h.overall >= 0.8 ? 'text-sage-600' : h.overall >= 0.5 ? 'text-amber-600' : 'text-coral-500'}`}>{h.overall.toFixed(2)}</span>
                    <TrustDecisionChip decision={h.decision} />
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Demonstration scenarios */}
      <div className="mt-6">
        <div className="flex items-center gap-2 mb-3">
          <Beaker size={16} className="text-teal-500" />
          <h2 className="font-display font-bold text-slate-800">Context conflict detection — demonstration scenarios</h2>
        </div>
        <div className="p-3 mb-4 rounded-xl bg-amber-50 border border-amber-100 text-xs text-amber-700 flex gap-2">
          <Info size={14} className="flex-shrink-0 mt-0.5" />
          All scenario context data below is <strong>simulated for demonstration</strong> and marked as such. It never affects real delivery decisions.
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          {scenarios?.map((s) => (
            <Card key={s.key} padding="md">
              <div className="flex items-start justify-between gap-3 mb-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-lg bg-teal-500 text-white text-xs font-bold flex items-center justify-center">{s.key}</span>
                    <h3 className="font-display font-semibold text-slate-800 text-sm">{s.title}</h3>
                  </div>
                  <p className="text-xs text-slate-500 mt-1.5">{s.description}</p>
                </div>
                <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-1 rounded-full bg-amber-50 text-amber-600 border border-amber-100 flex-shrink-0">
                  Simulated
                </span>
              </div>

              <div className="flex items-center gap-3 my-3">
                <ScoreGauge value={s.trust.overall} />
                <div className="flex-1 space-y-2">
                  <ScoreBar label="Freshness" value={s.trust.freshness} />
                  <ScoreBar label="Reliability" value={s.trust.reliability} />
                  <ScoreBar label="Consistency" value={s.trust.consistency} />
                </div>
              </div>

              <div className="space-y-1.5">
                {s.params.map((p) => {
                  const unreliable = s.unreliableParams.includes(p.key);
                  return (
                    <div
                      key={p.key}
                      className={`flex items-center gap-2 p-2 rounded-lg text-xs ${
                        unreliable ? 'bg-coral-50 border border-coral-100' : 'bg-slate-50 border border-slate-100'
                      }`}
                    >
                      <span className={`font-semibold ${unreliable ? 'text-coral-600' : 'text-slate-600'}`}>
                        {PARAM_META[p.key].label}:
                      </span>
                      <span className="text-slate-600">{p.reportedValue}</span>
                      <span className="ml-auto flex items-center gap-1.5">
                        {unreliable && <ShieldAlert size={12} className="text-coral-500" />}
                        <ValidityChip validity={p.validity} />
                      </span>
                    </div>
                  );
                })}
              </div>

              <ul className="mt-3 space-y-1.5">
                {s.explanation.map((e, i) => (
                  <li key={i} className="text-[11px] text-slate-500 flex gap-1.5">
                    <AlertTriangle size={11} className="text-amber-500 flex-shrink-0 mt-0.5" />{e}
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
