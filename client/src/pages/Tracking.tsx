import React, { useState, useEffect, useCallback } from 'react';
import {
  Search, Download, ChevronLeft, ChevronRight, ChevronDown, Inbox,
  AlertCircle, Calendar, BadgeCheck, Clock,
} from 'lucide-react';
import { PageHeader } from '../components/layout/AppLayout';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { MessageStatusChip, PriorityChip, ChannelChip, AckStatusChip } from '../components/ui/StatusChip';
import { TableRowSkeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { DeliveryTimeline } from '../components/DeliveryTimeline';
import { Modal } from '../components/ui/Modal';
import { apiGet } from '../api/client';
import { MessageRecipient, MessageStatus, AssuranceTimelineEntry } from '../types';

const STATUSES: MessageStatus[] = ['QUEUED', 'DEFERRED', 'SENT', 'DELIVERED', 'READ', 'FAILED'];

export function Tracking() {
  const [items, setItems] = useState<MessageRecipient[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<MessageRecipient | null>(null);
  const [assuranceTimeline, setAssuranceTimeline] = useState<AssuranceTimelineEntry[] | null>(null);

  const openAssuranceTimeline = async (mrId: string) => {
    setAssuranceTimeline(null);
    try {
      const r = await apiGet<{ timeline: AssuranceTimelineEntry[] }>(`/assurance/timeline/${mrId}`);
      setAssuranceTimeline(r.timeline);
    } catch {
      setAssuranceTimeline([]);
    }
  };

  const [filters, setFilters] = useState({
    search: '',
    status: '',
    channel: '',
    from: '',
    to: '',
  });
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(filters.search), 400);
    return () => clearTimeout(t);
  }, [filters.search]);

  const pageSize = 20;

  const load = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(pageSize),
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.channel ? { channel: filters.channel } : {}),
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
      ...(filters.from ? { from: filters.from } : {}),
      ...(filters.to ? { to: filters.to } : {}),
    });
    apiGet<{ total: number; items: MessageRecipient[] }>(`/tracking?${params}`)
      .then((r) => { setTotal(r.total); setItems(r.items); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [page, filters.status, filters.channel, debouncedSearch, filters.from, filters.to]);

  useEffect(() => { load(); }, [load]);

  const handleExport = () => {
    const params = new URLSearchParams();
    if (filters.status) params.set('status', filters.status);
    if (filters.channel) params.set('channel', filters.channel);
    if (debouncedSearch) params.set('search', debouncedSearch);
    window.open(`/api/tracking/export?${params}`, '_blank');
  };

  const totalPages = Math.ceil(total / pageSize);

  return (
    <div>
      <PageHeader
        title="Delivery Tracking"
        subtitle="Complete log of every message and its delivery lifecycle."
      >
        <Button variant="outline" size="sm" leftIcon={<Download size={15} />} onClick={handleExport}>
          Export CSV
        </Button>
      </PageHeader>

      {/* Filters */}
      <Card padding="sm" className="mb-5">
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-48">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={filters.search}
              onChange={(e) => { setFilters((f) => ({ ...f, search: e.target.value })); setPage(1); }}
              placeholder="Search subject or body…"
              className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-400"
            />
          </div>
          <select
            value={filters.status}
            onChange={(e) => { setFilters((f) => ({ ...f, status: e.target.value })); setPage(1); }}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-400"
            aria-label="Filter by status"
          >
            <option value="">All statuses</option>
            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select
            value={filters.channel}
            onChange={(e) => { setFilters((f) => ({ ...f, channel: e.target.value })); setPage(1); }}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-400"
            aria-label="Filter by channel"
          >
            <option value="">All channels</option>
            {['IN_APP', 'PUSH', 'EMAIL', 'SMS'].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <div className="flex items-center gap-2">
            <Calendar size={15} className="text-slate-400" />
            <input type="date" value={filters.from} onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))} className="px-2 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-400" aria-label="From date" />
            <span className="text-slate-400 text-xs">–</span>
            <input type="date" value={filters.to} onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))} className="px-2 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-400" aria-label="To date" />
          </div>
        </div>
      </Card>

      {/* Table */}
      <Card padding="none">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px]" role="table">
            <thead>
              <tr className="border-b border-slate-100">
                {['Subject', 'Sender', 'Recipient', 'Priority', 'Channel', 'Status', 'Assurance', 'Attempts', 'Queued at', ''].map((h) => (
                  <th key={h} scope="col" className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                [...Array(8)].map((_, i) => <TableRowSkeleton key={i} cols={10} />)
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={10}>
                    <EmptyState
                      icon={Inbox}
                      title="No messages found"
                      description="Try adjusting your filters, or send a message to get started."
                    />
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-4 py-3 max-w-[180px]">
                      <span className="text-sm font-medium text-slate-800 truncate block">{item.message.subject}</span>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600">{item.message.sender.name}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{item.recipient.name}</td>
                    <td className="px-4 py-3"><PriorityChip priority={item.message.priority as never} /></td>
                    <td className="px-4 py-3">{item.channel ? <ChannelChip channel={item.channel} /> : <span className="text-xs text-slate-400">—</span>}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1">
                        <MessageStatusChip status={item.status} />
                        {/* Email channel shows "unconfirmed" because SMTP has no delivery receipt */}
                        {item.status === 'SENT' && item.channel === 'EMAIL' && (
                          <span className="text-[10px] text-amber-600 font-medium">unconfirmed</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {item.message.requireAcknowledgement ? (
                        item.ackStatus ? (
                          <AckStatusChip status={item.ackStatus as never} />
                        ) : (
                          <AckStatusChip status="AWAITING" />
                        )
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600 text-center">{item.retryCount}</td>
                    <td className="px-4 py-3 text-xs text-slate-400 whitespace-nowrap">
                      {new Date(item.queuedAt).toLocaleString([], { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => {
                          setSelected(item);
                          setAssuranceTimeline(null);
                          if (item.message.requireAcknowledgement) openAssuranceTimeline(item.id);
                        }}
                        className="p-1.5 rounded-lg hover:bg-teal-50 text-slate-400 hover:text-teal-600 transition-colors focus:outline-none focus:ring-2 focus:ring-teal-400"
                        aria-label="View details"
                      >
                        <ChevronDown size={15} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between p-4 border-t border-slate-100">
            <span className="text-sm text-slate-500">
              {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}
            </span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" leftIcon={<ChevronLeft size={14} />} onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>Prev</Button>
              <Button variant="outline" size="sm" rightIcon={<ChevronRight size={14} />} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages}>Next</Button>
            </div>
          </div>
        )}
      </Card>

      {/* Detail modal */}
      <Modal open={!!selected} onClose={() => setSelected(null)} title="Delivery details" maxWidth="max-w-2xl">
        {selected && (
          <div className="space-y-5">
            <div className="grid sm:grid-cols-2 gap-4 text-sm">
              <div><span className="text-slate-500">Subject</span><br /><strong className="text-slate-800">{selected.message.subject}</strong></div>
              <div><span className="text-slate-500">Priority</span><br /><PriorityChip priority={selected.message.priority as never} /></div>
              <div><span className="text-slate-500">From</span><br /><strong className="text-slate-800">{selected.message.sender.name}</strong></div>
              <div><span className="text-slate-500">To</span><br /><strong className="text-slate-800">{selected.recipient.name}</strong></div>
              <div><span className="text-slate-500">Channel</span><br />{selected.channel ? <ChannelChip channel={selected.channel} /> : '—'}</div>
              <div><span className="text-slate-500">Format</span><br /><strong className="text-slate-800">{selected.format ?? '—'}</strong></div>
            </div>

            <div>
              <h4 className="font-semibold text-slate-700 mb-3 text-sm">Delivery timeline</h4>
              <DeliveryTimeline
                currentStatus={selected.status}
                timestamps={{ queuedAt: selected.queuedAt, sentAt: selected.sentAt, deliveredAt: selected.deliveredAt, readAt: selected.readAt, failedAt: selected.failedAt }}
                decisionReason={selected.decisionReason}
              />
              {selected.status === 'SENT' && selected.channel === 'EMAIL' && (
                <div className="mt-3 p-3 rounded-xl bg-amber-50 border border-amber-100 text-xs text-amber-700 flex gap-2">
                  <AlertCircle size={14} className="flex-shrink-0 mt-0.5" />
                  <span>
                    <strong>Sent — delivery unconfirmed.</strong> The Gmail SMTP server accepted the submission,
                    but email delivery to the recipient's inbox cannot be confirmed (SMTP provides no delivery receipt).
                    The message may still be in transit or in the spam folder.
                  </span>
                </div>
              )}
            </div>

            {selected.message.requireAcknowledgement && (
              <div>
                <h4 className="font-semibold text-slate-700 mb-2 text-sm flex items-center gap-2">
                  <BadgeCheck size={14} className="text-teal-500" />
                  Assurance — acknowledgement tracking
                </h4>
                <div className="p-3 rounded-xl bg-sage-50/60 border border-sage-100 text-sm space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs text-slate-500">Required response:</span>
                    <span className="text-xs font-semibold text-teal-700">
                      {(selected.message.requiredAcknowledgement ?? '—').replace(/_/g, ' ')}
                    </span>
                    {selected.ackStatus && <AckStatusChip status={selected.ackStatus as never} />}
                  </div>
                  <div className="flex items-center gap-2 flex-wrap text-xs text-slate-500">
                    <Clock size={12} />
                    <span>
                      Acknowledged: {selected.acknowledgedAt ? new Date(selected.acknowledgedAt).toLocaleString() : 'awaiting response'}
                    </span>
                  </div>
                </div>
                {assuranceTimeline && (
                  <div className="mt-3">
                    <h5 className="text-xs font-semibold text-slate-600 mb-2">Assurance timeline (every delivery &amp; acknowledgement event)</h5>
                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                      {assuranceTimeline.length === 0 ? (
                        <p className="text-xs text-slate-400">No assurance events yet.</p>
                      ) : assuranceTimeline.map((e, i) => (
                        <div key={i} className={`flex items-start gap-2 p-2 rounded-lg text-xs border ${e.system ? 'bg-slate-50 border-slate-100' : 'bg-teal-50 border-teal-100'}`}>
                          <span className={`w-1.5 h-1.5 rounded-full mt-1 flex-shrink-0 ${e.system ? 'bg-slate-300' : 'bg-teal-500'}`} />
                          <div className="flex-1 min-w-0">
                            <span className="font-medium text-slate-700">{e.label}</span>
                            {e.detail && <p className="text-slate-500 mt-0.5">{e.detail}</p>}
                          </div>
                          <span className="text-slate-400 whitespace-nowrap">
                            {new Date(e.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {selected.attempts && selected.attempts.length > 0 && (
              <div>
                <h4 className="font-semibold text-slate-700 mb-2 text-sm">Attempts</h4>
                <div className="space-y-2">
                  {selected.attempts.map((a) => (
                    <div key={a.id} className={`flex items-start gap-3 p-3 rounded-xl text-sm border ${a.outcome === 'SUCCESS' ? 'bg-sage-50 border-sage-100' : 'bg-coral-50 border-coral-100'}`}>
                      <span className={`font-semibold ${a.outcome === 'SUCCESS' ? 'text-sage-600' : 'text-coral-500'}`}>#{a.attemptNumber}</span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <ChannelChip channel={a.channel} />
                          <span className="text-xs text-slate-400">{a.durationMs}ms</span>
                        </div>
                        {a.errorMessage && <p className="text-xs text-coral-600 mt-1 truncate">{a.errorMessage}</p>}
                      </div>
                      <span className="text-xs text-slate-400 whitespace-nowrap">
                        {new Date(a.attemptedAt).toLocaleTimeString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selected.lastError && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-coral-50 border border-coral-100 text-coral-700 text-sm">
                <AlertCircle size={15} className="flex-shrink-0 mt-0.5" />
                <span>{selected.lastError}</span>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
