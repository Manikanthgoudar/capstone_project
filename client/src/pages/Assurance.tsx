import React, { useCallback, useEffect, useState } from 'react';
import {
  BadgeCheck, Inbox, Bell, Clock, Send, CheckCircle2, HelpCircle, AlertTriangle,
  ShieldAlert, RefreshCw, Beaker, Timer, ListChecks, Eye, EyeOff,
} from 'lucide-react';
import { PageHeader } from '../components/layout/AppLayout';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { AckStatusChip, ResponseChip, MessageStatusChip, PriorityChip } from '../components/ui/StatusChip';
import { useSocket, getSocket } from '../hooks/useSocket';
import { apiGet, apiPost } from '../api/client';
import {
  AssuranceInboxItem, AssurancePendingItem, AssuranceTimelineEntry, AckResponse,
} from '../types';

const RESPONSES: Array<{ value: AckResponse; label: string; hint: string }> = [
  { value: 'RECEIVED', label: 'Received', hint: 'I have received the message' },
  { value: 'UNDERSTOOD', label: 'Understood', hint: 'I have read and understood it' },
  { value: 'WILL_DO', label: 'Will do', hint: 'I will perform the requested action' },
  { value: 'NEED_CLARIFICATION', label: 'Need clarification', hint: 'Something is unclear' },
];

function timeAgo(iso: string | null) {
  if (!iso) return '—';
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.floor(h / 24)} d ago`;
}

function untilLabel(iso: string | null) {
  if (!iso) return 'no deadline';
  const diff = new Date(iso).getTime() - Date.now();
  if (diff < 0) return `overdue by ${Math.floor(-diff / 3600000) || 1} h`;
  const h = Math.floor(diff / 3600000);
  if (h < 1) return `due in ${Math.max(1, Math.floor(diff / 60000))} min`;
  if (h < 48) return `due in ${h} h`;
  return `due in ${Math.floor(h / 24)} d`;
}

type Tab = 'sender' | 'recipient';

export function Assurance() {
  const [tab, setTab] = useState<Tab>('sender');

  // Sender side
  const [pending, setPending] = useState<AssurancePendingItem[]>([]);
  const [loadingPending, setLoadingPending] = useState(true);
  const [reminding, setReminding] = useState<string | null>(null);
  const [remindMsg, setRemindMsg] = useState('');

  // Recipient side
  const [inbox, setInbox] = useState<AssuranceInboxItem[]>([]);
  const [loadingInbox, setLoadingInbox] = useState(true);
  const [responding, setResponding] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [ackMsg, setAckMsg] = useState('');

  // Timeline
  const [timeline, setTimeline] = useState<{ id: string; entries: AssuranceTimelineEntry[] } | null>(null);

  // Demo
  const [demoInfo, setDemoInfo] = useState<{ demoAccounts: Array<{ role: string; name: string; email: string; password: string }>; note: string } | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [showPw, setShowPw] = useState(false);

  const { socket } = useSocket();

  const loadPending = useCallback(() => {
    setLoadingPending(true);
    apiGet<{ items: AssurancePendingItem[] }>('/assurance/pending')
      .then((r) => setPending(r.items))
      .catch(() => {})
      .finally(() => setLoadingPending(false));
  }, []);

  const loadInbox = useCallback(() => {
    setLoadingInbox(true);
    apiGet<{ items: AssuranceInboxItem[] }>('/assurance/inbox')
      .then((r) => {
        setInbox(r.items);
        // Confirm delivery of any message we can now see (system receipt)
        const sock = getSocket();
        if (sock) {
          for (const it of r.items) {
            if (!it.deliveredAt) {
              sock.emit('message:delivered', { messageRecipientId: it.id });
            }
          }
        }
      })
      .catch(() => {})
      .finally(() => setLoadingInbox(false));
  }, []);

  useEffect(() => { loadPending(); loadInbox(); }, [loadPending, loadInbox]);

  // Live updates when a recipient acknowledges one of my messages
  useEffect(() => {
    if (!socket) return;
    const onAck = () => loadPending();
    socket.on('ack:update', onAck);
    return () => { socket.off('ack:update', onAck); };
  }, [socket, loadPending]);

  const sendReminder = async (id: string) => {
    setReminding(id);
    setRemindMsg('');
    try {
      await apiPost(`/assurance/${id}/remind`);
      setRemindMsg('Reminder sent — a single notification. The recipient is never spammed automatically.');
      loadPending();
    } catch (e) {
      setRemindMsg(e instanceof Error ? e.message : 'Could not send reminder');
    } finally {
      setReminding(null);
    }
  };

  const acknowledge = async (id: string, response: AckResponse) => {
    setResponding(id);
    setAckMsg('');
    try {
      const r = await apiPost<{ note: string }>(`/assurance/${id}/acknowledge`, {
        response, ...(note ? { note } : {}),
      });
      setAckMsg(r.note);
      setNote('');
      loadInbox();
    } catch (e) {
      setAckMsg(e instanceof Error ? e.message : 'Could not record acknowledgement');
    } finally {
      setResponding(null);
    }
  };

  const openTimeline = async (id: string) => {
    setTimeline(null);
    try {
      const r = await apiGet<{ timeline: AssuranceTimelineEntry[] }>(`/assurance/timeline/${id}`);
      setTimeline({ id, entries: r.timeline });
    } catch {
      setTimeline({ id, entries: [] });
    }
  };

  const seedDemo = async () => {
    setSeeding(true);
    try {
      const r = await apiPost<{
        demoAccounts: Array<{ role: string; name: string; email: string; password: string }>;
        note: string;
      }>('/assurance/demo-seed');
      setDemoInfo(r);
      loadInbox();
      loadPending();
    } catch (e) {
      setAckMsg(e instanceof Error ? e.message : 'Demo seed failed');
    } finally {
      setSeeding(false);
    }
  };

  const overdue = pending.filter((p) => p.overdue).length;
  const awaiting = pending.filter((p) => !p.overdue).length;

  const senderStats = [
    { label: 'Awaiting acknowledgement', value: awaiting, icon: Clock, cls: 'bg-amber-50 border-amber-100 text-amber-600' },
    { label: 'Overdue', value: overdue, icon: AlertTriangle, cls: 'bg-coral-50 border-coral-100 text-coral-600' },
  ];

  return (
    <div>
      <PageHeader
        title="Message Assurance"
        subtitle="Explicit recipient acknowledgement tracking — distinct from system delivery receipts."
      >
        <Button variant="outline" size="sm" leftIcon={<RefreshCw size={14} />} onClick={() => { loadPending(); loadInbox(); }}>
          Refresh
        </Button>
      </PageHeader>

      {/* Tabs */}
      <div className="flex gap-2 mb-5">
        {([
          { key: 'sender', label: 'Sender assurance', icon: ListChecks },
          { key: 'recipient', label: 'Recipient inbox', icon: Inbox },
        ] as const).map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium border transition-all ${
              tab === key
                ? 'bg-teal-500 text-white border-teal-500'
                : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
            }`}
            aria-pressed={tab === key}
          >
            <Icon size={15} />
            {label}
          </button>
        ))}
      </div>

      {tab === 'sender' && (
        <div className="space-y-5">
          {/* Status dashboard */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {senderStats.map((s) => (
              <div key={s.label} className={`p-4 rounded-2xl border ${s.cls}`}>
                <s.icon size={16} className="mb-2" />
                <div className="text-2xl font-bold">{s.value}</div>
                <div className="text-[11px] opacity-80">{s.label}</div>
              </div>
            ))}
            <div className="p-4 rounded-2xl border bg-sage-50 border-sage-100 text-sage-600">
              <CheckCircle2 size={16} className="mb-2" />
              <div className="text-2xl font-bold">—</div>
              <div className="text-[11px] opacity-80">Acknowledged (resolved items leave this list)</div>
            </div>
            <div className="p-4 rounded-2xl border bg-sky-50 border-sky-100 text-sky-600">
              <HelpCircle size={16} className="mb-2" />
              <div className="text-2xl font-bold">—</div>
              <div className="text-[11px] opacity-80">Clarification requested (shown per item)</div>
            </div>
          </div>

          {remindMsg && (
            <div className="p-3 rounded-xl bg-teal-50 border border-teal-100 text-sm text-teal-700">{remindMsg}</div>
          )}

          {/* Pending list */}
          <Card padding="none">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-display font-semibold text-slate-700 text-sm">Awaiting acknowledgement</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Every item shows delivery progress (sent / delivered / read) and the recipient's explicit response state.
                </p>
              </div>
            </div>
            {loadingPending ? (
              <div className="p-4 space-y-3">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}</div>
            ) : pending.length === 0 ? (
              <EmptyState
                icon={BadgeCheck}
                title="Nothing awaiting acknowledgement"
                description="Send a message with 'Require acknowledgement' from the Compose page, or start demonstration mode below."
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {pending.map((p) => (
                  <div key={p.id} className="p-4">
                    <div className="flex flex-wrap items-start gap-3">
                      <div className="flex-1 min-w-56">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-slate-800">{p.message.subject}</span>
                          <PriorityChip priority={p.message.priority as never} />
                          <span className="text-xs text-slate-400">→ {p.recipient.name}</span>
                        </div>
                        <div className="flex items-center gap-3 mt-2 flex-wrap text-xs">
                          <span className="flex items-center gap-1 text-slate-500">
                            <Send size={11} /> {p.sentAt ? 'Sent' : 'Queued'}
                          </span>
                          <span className="flex items-center gap-1 text-slate-500">
                            <CheckCircle2 size={11} className={p.deliveredAt ? 'text-sage-500' : 'text-slate-300'} />
                            {p.deliveredAt ? 'Delivered' : 'Not delivered'}
                          </span>
                          <span className="flex items-center gap-1 text-slate-500">
                            <Eye size={11} className={p.readAt ? 'text-sage-500' : 'text-slate-300'} />
                            {p.readAt ? `Read ${timeAgo(p.readAt)}` : 'Unread'}
                          </span>
                          <AckStatusChip status="AWAITING" />
                          {p.requiredAcknowledgement && (
                            <span className="flex items-center gap-1 text-teal-600 font-medium">
                              wants: <ResponseChip response={p.requiredAcknowledgement} />
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-2 text-xs">
                          <Timer size={12} className={p.overdue ? 'text-coral-500' : 'text-slate-400'} />
                          <span className={p.overdue ? 'text-coral-600 font-medium' : 'text-slate-500'}>
                            {untilLabel(p.deadlineAt)}
                          </span>
                          {p.overdue && <span className="text-[10px] uppercase font-bold text-coral-500 bg-coral-50 border border-coral-100 px-1.5 py-0.5 rounded">Overdue</span>}
                        </div>
                      </div>
                      <div className="flex flex-col gap-2">
                        <Button
                          size="sm"
                          variant={p.overdue ? 'primary' : 'outline'}
                          leftIcon={<Bell size={13} />}
                          loading={reminding === p.id}
                          disabled={!p.reminderAvailable}
                          onClick={() => sendReminder(p.id)}
                        >
                          {p.reminderAvailable ? 'Send reminder' : 'Reminder sent'}
                        </Button>
                        <Button size="sm" variant="ghost" leftIcon={<Clock size={13} />} onClick={() => openTimeline(p.id)}>
                          Timeline
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Demonstration mode */}
          <Card padding="md">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div>
                <h3 className="font-display font-semibold text-slate-700 text-sm flex items-center gap-2">
                  <Beaker size={15} className="text-teal-500" /> Demonstration mode
                </h3>
                <p className="text-xs text-slate-500 mt-1 max-w-lg">
                  Seeds two sample accounts — <strong>Demo Sender</strong> and <strong>Demo Recipient</strong> — and a
                  sample acknowledgement-required message in each direction, so you can act as both sender and recipient.
                </p>
              </div>
              <Button onClick={seedDemo} loading={seeding} leftIcon={<Beaker size={14} />}>
                Seed demo accounts
              </Button>
            </div>

            {demoInfo && (
              <div className="mt-4 p-4 rounded-xl bg-slate-50 border border-slate-100">
                <p className="text-xs text-slate-600 mb-3">{demoInfo.note}</p>
                <div className="grid sm:grid-cols-2 gap-3">
                  {demoInfo.demoAccounts.map((a) => (
                    <div key={a.email} className="p-3 rounded-xl bg-white border border-slate-100">
                      <div className="text-xs font-semibold text-teal-700 uppercase">{a.role}</div>
                      <div className="text-sm text-slate-700 font-medium">{a.name}</div>
                      <div className="text-xs text-slate-500 flex items-center gap-2">
                        <span className="font-mono">{a.email}</span>
                      </div>
                      <div className="text-xs text-slate-500 flex items-center gap-1">
                        <span className="font-mono">{showPw ? a.password : '••••••••••'}</span>
                        <button onClick={() => setShowPw((s) => !s)} className="text-slate-400 hover:text-teal-600" aria-label="Toggle password visibility">
                          {showPw ? <EyeOff size={12} /> : <Eye size={12} />}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-slate-400 mt-2">
                  A sample message from Demo Sender requiring <em>“Will do”</em> has been delivered to your recipient inbox — switch to the Recipient inbox tab.
                </p>
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'recipient' && (
        <div className="space-y-5">
          {ackMsg && (
            <div className="p-3 rounded-xl bg-teal-50 border border-teal-100 text-sm text-teal-700 flex gap-2">
              <ShieldAlert size={14} className="flex-shrink-0 mt-0.5" />
              {ackMsg}
            </div>
          )}

          <Card padding="none">
            <div className="p-4 border-b border-slate-100">
              <h3 className="font-display font-semibold text-slate-700 text-sm">Inbox — messages awaiting your response</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Delivery receipts are system-generated. An acknowledgement is your explicit response — it does not prove you performed the promised action.
              </p>
            </div>
            {loadingInbox ? (
              <div className="p-4 space-y-3">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-20 w-full" />)}</div>
            ) : inbox.length === 0 ? (
              <EmptyState icon={Inbox} title="No messages" description="Messages sent to you will appear here." />
            ) : (
              <div className="divide-y divide-slate-100">
                {inbox.map((m) => {
                  const needsResponse = m.requiresAck && !m.acknowledgedAt;
                  return (
                    <div key={m.id} className="p-4">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className="text-sm font-semibold text-slate-800">{m.message.subject}</span>
                        <PriorityChip priority={m.message.priority as never} />
                        <MessageStatusChip status={m.status as never} />
                        {m.ackStatus && <AckStatusChip status={m.ackStatus} />}
                        {m.overdue && (
                          <span className="text-[10px] uppercase font-bold text-coral-500 bg-coral-50 border border-coral-100 px-1.5 py-0.5 rounded">Overdue</span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mb-2">
                        From {m.message.sender.name} · {timeAgo(m.queuedAt)}
                        {m.requiresAck && m.message.requiredAcknowledgement && (
                          <> · sender requests <strong className="text-teal-600">{m.message.requiredAcknowledgement.replace(/_/g, ' ')}</strong>
                          {m.deadlineAt && <> ({untilLabel(m.deadlineAt)})</>}</>
                        )}
                      </p>
                      <p className="text-sm text-slate-600 whitespace-pre-wrap mb-3">{m.message.body}</p>

                      {needsResponse ? (
                        <div className="p-3 rounded-xl bg-teal-50/50 border border-teal-100">
                          <div className="text-xs font-medium text-teal-800 mb-2">Choose your acknowledgement response:</div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {RESPONSES.map((r) => {
                              const isRequired = m.message.requiredAcknowledgement === r.value;
                              return (
                                <button
                                  key={r.value}
                                  onClick={() => acknowledge(m.id, r.value)}
                                  disabled={responding === m.id}
                                  title={r.hint}
                                  className={`p-2.5 rounded-xl text-sm font-medium border transition-all disabled:opacity-50
                                    ${isRequired
                                      ? 'bg-teal-500 text-white border-teal-500 shadow-sm'
                                      : 'bg-white text-slate-600 border-slate-200 hover:border-teal-300 hover:bg-teal-50'}`}
                                >
                                  {r.label}
                                  {isRequired && <div className="text-[10px] font-normal opacity-80 mt-0.5">requested by sender</div>}
                                </button>
                              );
                            })}
                          </div>
                          <input
                            type="text"
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            placeholder="Optional note to the sender (e.g. a clarification question)…"
                            maxLength={500}
                            className="w-full mt-2 px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-400"
                          />
                          {responding === m.id && <p className="text-xs text-teal-600 mt-2">Recording your response…</p>}
                        </div>
                      ) : m.requiresAck && m.acknowledgedAt ? (
                        <div className="p-3 rounded-xl bg-sage-50 border border-sage-100 text-xs text-sage-700 flex items-center gap-2">
                          <CheckCircle2 size={14} />
                          You acknowledged this message {timeAgo(m.acknowledgedAt)}.
                        </div>
                      ) : (
                        <button
                          onClick={() => apiPost(`/messages/${m.id}/read`).then(loadInbox).catch(() => {})}
                          className="text-xs text-teal-600 hover:underline"
                        >
                          {m.readAt ? 'Read' : 'Mark as read'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Assurance timeline modal */}
      <Modal open={!!timeline} onClose={() => setTimeline(null)} title="Assurance timeline" maxWidth="max-w-xl">
        {timeline && (timeline.entries.length ? (
          <ol className="relative border-l-2 border-teal-100 ml-2 space-y-5">
            {timeline.entries.map((e, i) => (
              <li key={i} className="ml-5">
                <span
                  className={`absolute -left-[11px] w-5 h-5 rounded-full border-2 border-white flex items-center justify-center ${
                    e.system ? 'bg-slate-300' : e.kind.startsWith('ATTEMPT_FAIL') ? 'bg-coral-400' : 'bg-teal-500'
                  }`}
                >
                  {e.system
                    ? <span className="w-1.5 h-1.5 bg-white rounded-full" />
                    : <CheckCircle2 size={11} className="text-white" />}
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`text-sm font-medium ${e.system ? 'text-slate-500' : 'text-slate-800'}`}>{e.label}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full border ${e.system ? 'bg-slate-50 border-slate-200 text-slate-400' : 'bg-teal-50 border-teal-100 text-teal-600'}">
                    {e.system ? 'system receipt' : 'explicit event'}
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {new Date(e.at).toLocaleString([], { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                {e.detail && <p className="text-xs text-slate-500 mt-0.5">{e.detail}</p>}
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-slate-400">No timeline events recorded for this message yet.</p>
        ))}
      </Modal>
    </div>
  );
}
