import React, { useState, useEffect, useRef, KeyboardEvent } from 'react';
import { Send, X, AlertCircle, CheckCircle2, Clock, Zap, Info, BadgeCheck } from 'lucide-react';
import { PageHeader } from '../components/layout/AppLayout';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { MessageStatusChip, ChannelChip } from '../components/ui/StatusChip';
import { Skeleton } from '../components/ui/Skeleton';
import { apiGet, apiPost } from '../api/client';
import { Decision } from '../types';
import { useAuthStore } from '../store/authStore';

interface UserOption {
  id: string;
  name: string;
  email: string;
}

interface SendResult {
  message: { id: string; subject: string; priority: string };
  results: Array<{
    recipientId: string;
    status: string;
    decision: Decision;
  }>;
}

function isValidEmail(val: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());
}

// A tag representing one recipient (registered user or free-form email)
interface RecipientTag {
  key: string;         // userId or email string
  label: string;       // display name or email
  email: string;
  userId?: string;     // set only for registered users
}

export function Compose() {
  const user = useAuthStore((s) => s.user);
  const [users, setUsers] = useState<UserOption[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);

  // Tags = selected recipients
  const [tags, setTags] = useState<RecipientTag[]>([]);
  // Current text in the recipient input
  const [inputVal, setInputVal] = useState('');
  // Whether the suggestion dropdown is open
  const [showSuggestions, setShowSuggestions] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState({
    subject: '',
    body: '',
    priority: 'NORMAL' as 'URGENT' | 'NORMAL' | 'LOW',
    mediaUrl: '',
  });

  // CAMD Message Assurance settings
  const [requireAck, setRequireAck] = useState(false);
  const [requiredResponse, setRequiredResponse] = useState<'RECEIVED' | 'UNDERSTOOD' | 'WILL_DO' | 'NEED_CLARIFICATION'>('UNDERSTOOD');
  const [ackDeadlineHours, setAckDeadlineHours] = useState(4);

  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<SendResult | null>(null);
  const [error, setError] = useState('');
  const [emailConfigured, setEmailConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    apiGet<{ users: UserOption[] }>('/messages/users')
      .then((r) => setUsers(r.users))
      .catch(() => {})
      .finally(() => setLoadingUsers(false));
    apiGet<{ channels: Record<string, { configured: boolean }> }>('/settings/channels')
      .then((r) => setEmailConfigured(r.channels?.email?.configured ?? false))
      .catch(() => setEmailConfigured(false));
  }, []);

  // Suggestions: registered users whose name/email matches input, not already tagged
  const taggedKeys = new Set(tags.map((t) => t.key));
  const suggestions = users.filter(
    (u) =>
      !taggedKeys.has(u.id) &&
      (u.name.toLowerCase().includes(inputVal.toLowerCase()) ||
        u.email.toLowerCase().includes(inputVal.toLowerCase()))
  );

  const addTag = (tag: RecipientTag) => {
    if (taggedKeys.has(tag.key)) return;
    setTags((prev) => [...prev, tag]);
    setInputVal('');
    setShowSuggestions(false);
    inputRef.current?.focus();
  };

  const addEmailTag = (email: string) => {
    const trimmed = email.trim();
    if (!isValidEmail(trimmed)) return;
    // Check if it matches a registered user
    const match = users.find((u) => u.email.toLowerCase() === trimmed.toLowerCase());
    if (match) {
      addTag({ key: match.id, label: match.name, email: match.email, userId: match.id });
    } else {
      addTag({ key: trimmed, label: trimmed, email: trimmed });
    }
  };

  const removeTag = (key: string) => setTags((prev) => prev.filter((t) => t.key !== key));

  const handleInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',' || e.key === 'Tab') {
      e.preventDefault();
      if (inputVal.trim()) addEmailTag(inputVal);
    } else if (e.key === 'Backspace' && !inputVal && tags.length) {
      setTags((prev) => prev.slice(0, -1));
    } else if (e.key === 'Escape') {
      setShowSuggestions(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResult(null);

    // Commit any pending text in the input
    if (inputVal.trim()) {
      if (!isValidEmail(inputVal.trim())) {
        setError('The recipient field has an incomplete email address. Press Enter to add it or clear it.');
        return;
      }
      addEmailTag(inputVal);
      return; // let state update, user presses Send again — avoids async state race
    }

    if (!tags.length) {
      setError('Add at least one recipient.');
      return;
    }

    const recipientIds = tags.filter((t) => t.userId).map((t) => t.userId!);
    const guestEmails = tags.filter((t) => !t.userId).map((t) => t.email);

    setSending(true);
    try {
      const data = await apiPost<SendResult>('/messages', {
        subject: form.subject,
        body: form.body,
        priority: form.priority,
        recipientIds,
        guestEmails,
        ...(form.mediaUrl ? { mediaUrl: form.mediaUrl } : {}),
        ...(requireAck
          ? {
              requireAcknowledgement: true,
              requiredAcknowledgement: requiredResponse,
              ackDeadlineMinutes: ackDeadlineHours * 60,
            }
          : {}),
      });
      setResult(data);
      setTags([]);
      setForm({ subject: '', body: '', priority: 'NORMAL', mediaUrl: '' });
      setRequireAck(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send');
    } finally {
      setSending(false);
    }
  };

  const timingIcon = (timing: string) => {
    if (timing === 'IMMEDIATE') return <Zap size={14} className="text-teal-500" />;
    if (timing.startsWith('DEFER')) return <Clock size={14} className="text-amber-500" />;
    return <Clock size={14} className="text-slate-400" />;
  };

  return (
    <div>
      <PageHeader
        title="Compose"
        subtitle="Write a message and let the engine decide how to deliver it."
      />

      <div className="grid lg:grid-cols-5 gap-6">
        {/* Form */}
        <Card className="lg:col-span-3" padding="md">
          {emailConfigured === false && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 border border-amber-100 text-amber-700 text-xs mb-5" role="alert">
              <AlertCircle size={14} className="flex-shrink-0 mt-0.5" />
              <span>
                <strong>Email delivery is unavailable.</strong> Gmail SMTP is not configured — messages will only reach recipients who are currently signed in to this website.
                To send real emails, configure SMTP credentials in <a href="#/app/settings" className="underline font-medium">Settings</a>.
              </span>
            </div>
          )}

          {error && (
            <div
              className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-100 text-red-600 text-sm mb-5"
              role="alert"
            >
              <AlertCircle size={16} className="flex-shrink-0" />
              {error}
            </div>
          )}

          <form onSubmit={handleSend} className="space-y-5" noValidate>
            {/* ── Recipients ── */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Recipients <span className="text-red-400">*</span>
              </label>

              {/* Tag input box */}
              <div
                className="min-h-[44px] flex flex-wrap gap-1.5 p-2 rounded-xl border border-slate-200 bg-slate-50
                           focus-within:ring-2 focus-within:ring-teal-400 focus-within:border-transparent cursor-text"
                onClick={() => inputRef.current?.focus()}
              >
                {tags.map((tag) => (
                  <span
                    key={tag.key}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-100 text-teal-800
                               text-xs font-medium max-w-[220px]"
                  >
                    <span className="truncate">{tag.label}</span>
                    <button
                      type="button"
                      onClick={(ev) => { ev.stopPropagation(); removeTag(tag.key); }}
                      className="flex-shrink-0 hover:text-teal-500 focus:outline-none"
                      aria-label={`Remove ${tag.label}`}
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}

                <input
                  ref={inputRef}
                  type="text"
                  value={inputVal}
                  onChange={(e) => {
                    setInputVal(e.target.value);
                    setShowSuggestions(true);
                  }}
                  onKeyDown={handleInputKeyDown}
                  onFocus={() => setShowSuggestions(true)}
                  onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                  placeholder={tags.length ? '' : 'Type a name or email, press Enter…'}
                  className="flex-1 min-w-[180px] bg-transparent outline-none text-sm text-slate-800
                             placeholder:text-slate-400 py-1 px-1"
                  autoComplete="off"
                />
              </div>

              {/* Suggestion dropdown */}
              {showSuggestions && (inputVal.length > 0) && (
                <div className="relative">
                  <div className="absolute z-10 w-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg
                                  max-h-48 overflow-y-auto">
                    {loadingUsers ? (
                      <div className="p-3 text-sm text-slate-400">Loading…</div>
                    ) : suggestions.length > 0 ? (
                      suggestions.map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onMouseDown={() =>
                            addTag({ key: u.id, label: u.name, email: u.email, userId: u.id })
                          }
                          className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-teal-50 text-left transition-colors"
                        >
                          <div className="w-7 h-7 rounded-full bg-teal-100 flex items-center justify-center
                                          text-teal-700 font-semibold text-xs flex-shrink-0">
                            {u.name[0]?.toUpperCase()}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-medium text-slate-700 truncate">{u.name}</div>
                            <div className="text-xs text-slate-400 truncate">{u.email}</div>
                          </div>
                        </button>
                      ))
                    ) : isValidEmail(inputVal) ? (
                      <button
                        type="button"
                        onMouseDown={() => addEmailTag(inputVal)}
                        className="w-full flex items-center gap-2 px-3 py-2.5 hover:bg-teal-50 text-left transition-colors"
                      >
                        <span className="text-sm text-slate-600">Send to </span>
                        <span className="text-sm font-medium text-teal-700">{inputVal.trim()}</span>
                        <span className="ml-auto text-xs text-slate-400">↵ Enter</span>
                      </button>
                    ) : (
                      <div className="px-3 py-2.5 text-sm text-slate-400">
                        No matches — type a full email to invite
                      </div>
                    )}
                  </div>
                </div>
              )}

              <p className="mt-1.5 text-xs text-slate-400">
                Pick registered users from the dropdown, or type any email address and press <kbd className="px-1 py-0.5 rounded bg-slate-100 text-slate-500 font-mono text-[11px]">Enter</kbd>.
              </p>
            </div>

            {/* Subject */}
            <div>
              <label htmlFor="subject" className="block text-sm font-medium text-slate-700 mb-1.5">
                Subject <span className="text-red-400">*</span>
              </label>
              <input
                id="subject"
                type="text"
                value={form.subject}
                onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
                required
                maxLength={200}
                placeholder="Message subject"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800
                           focus:outline-none focus:ring-2 focus:ring-teal-400 focus:border-transparent
                           placeholder:text-slate-400 text-sm"
              />
            </div>

            {/* Body */}
            <div>
              <label htmlFor="body" className="block text-sm font-medium text-slate-700 mb-1.5">
                Message body <span className="text-red-400">*</span>
              </label>
              <textarea
                id="body"
                value={form.body}
                onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
                required
                maxLength={5000}
                rows={5}
                placeholder="Write your message here…"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800
                           focus:outline-none focus:ring-2 focus:ring-teal-400 focus:border-transparent
                           placeholder:text-slate-400 text-sm resize-none"
              />
            </div>

            {/* Priority */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Priority</label>
              <div className="flex gap-2">
                {(['URGENT', 'NORMAL', 'LOW'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, priority: p }))}
                    className={`flex-1 py-2 rounded-xl text-sm font-medium border transition-all
                      ${form.priority === p
                        ? p === 'URGENT'
                          ? 'bg-red-500 text-white border-red-500'
                          : p === 'NORMAL'
                          ? 'bg-sky-500 text-white border-sky-500'
                          : 'bg-slate-500 text-white border-slate-500'
                        : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'}
                    `}
                    aria-pressed={form.priority === p}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            {/* ── CAMD Message Assurance ── */}
            <div className="p-4 rounded-xl bg-sage-50/60 border border-sage-100">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={requireAck}
                  onChange={(e) => setRequireAck(e.target.checked)}
                  className="w-4 h-4 accent-teal-500"
                  id="require-ack"
                />
                <span className="text-sm font-medium text-slate-700">Require acknowledgement</span>
                <BadgeCheck size={15} className="text-teal-500 ml-auto" />
              </label>
              <p className="text-xs text-slate-500 mt-1.5 ml-7">
                Recipients must send an explicit response. Delivery receipts (delivered/read) are system-generated and never count as an acknowledgement.
              </p>

              {requireAck && (
                <div className="mt-4 ml-7 space-y-3">
                  <div>
                    <span className="block text-xs font-medium text-slate-600 mb-1.5">Required response from recipient</span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {([
                        { v: 'RECEIVED', l: 'Received' },
                        { v: 'UNDERSTOOD', l: 'Understood' },
                        { v: 'WILL_DO', l: 'Will do' },
                        { v: 'NEED_CLARIFICATION', l: 'Need clarification' },
                      ] as const).map(({ v, l }) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setRequiredResponse(v)}
                          className={`py-2 px-2 rounded-xl text-xs font-medium border transition-all ${
                            requiredResponse === v
                              ? 'bg-teal-500 text-white border-teal-500'
                              : 'bg-white text-slate-600 border-slate-200 hover:border-teal-300'
                          }`}
                          aria-pressed={requiredResponse === v}
                        >
                          {l}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label htmlFor="ack-deadline" className="block text-xs font-medium text-slate-600 mb-1.5">
                      Acknowledgement deadline
                    </label>
                    <select
                      id="ack-deadline"
                      value={ackDeadlineHours}
                      onChange={(e) => setAckDeadlineHours(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-400"
                    >
                      <option value={1}>1 hour</option>
                      <option value={4}>4 hours</option>
                      <option value={12}>12 hours</option>
                      <option value={24}>1 day</option>
                      <option value={72}>3 days</option>
                      <option value={168}>1 week</option>
                    </select>
                    <p className="text-[11px] text-slate-400 mt-1">
                      If the deadline passes, you can send one manual reminder from the Message Assurance page. Recipients are never spammed automatically.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Optional media URL */}
            <div>
              <label htmlFor="media" className="block text-sm font-medium text-slate-700 mb-1.5">
                Media URL <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <input
                id="media"
                type="url"
                value={form.mediaUrl}
                onChange={(e) => setForm((f) => ({ ...f, mediaUrl: e.target.value }))}
                placeholder="https://example.com/image.png"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800
                           focus:outline-none focus:ring-2 focus:ring-teal-400 focus:border-transparent
                           placeholder:text-slate-400 text-sm"
              />
            </div>

            <Button
              type="submit"
              loading={sending}
              size="lg"
              className="w-full"
              leftIcon={<Send size={16} />}
            >
              Send message
            </Button>
          </form>
        </Card>

        {/* Decision result */}
        <div className="lg:col-span-2 space-y-4">
          {result ? (
            <>
              <div className="flex items-center gap-2 p-4 rounded-xl bg-teal-50 border border-teal-100">
                <CheckCircle2 size={20} className="text-teal-500 flex-shrink-0" />
                <div>
                  <div className="font-medium text-teal-800 text-sm">Message submitted</div>
                  <div className="text-xs text-teal-600">{result.results.length} decision(s) made</div>
                </div>
              </div>

              {result.results.map((r, i) => (
                <Card key={i} padding="md">
                  <div className="flex items-center gap-2 mb-3">
                    <div className="text-sm font-medium text-slate-700">Recipient {i + 1}</div>
                    <MessageStatusChip status={r.status as never} />
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-500">Channel</span>
                      {r.decision.channel && <ChannelChip channel={r.decision.channel} />}
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-500">Timing</span>
                      <div className="flex items-center gap-1.5">
                        {timingIcon(r.decision.timing)}
                        <span className="text-sm font-medium text-slate-700">
                          {r.decision.timing.replace(/_/g, ' ')}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-500">Format</span>
                      <span className="text-sm font-medium text-slate-700">{r.decision.format}</span>
                    </div>
                  </div>
                  <div className="mt-3 p-3 rounded-lg bg-slate-50 border border-slate-100">
                    <div className="flex gap-2">
                      <Info size={13} className="text-slate-400 flex-shrink-0 mt-0.5" />
                      <p className="text-xs text-slate-600 italic">{r.decision.reason}</p>
                    </div>
                  </div>
                </Card>
              ))}
            </>
          ) : (
            <Card className="!bg-slate-50 !border-dashed" padding="md">
              <div className="text-center py-6">
                <div className="w-12 h-12 rounded-2xl bg-teal-50 flex items-center justify-center mx-auto mb-3">
                  <Zap size={22} className="text-teal-400" />
                </div>
                <h3 className="font-display font-semibold text-slate-700 mb-1">Engine decision preview</h3>
                <p className="text-sm text-slate-400">
                  After you send, the adaptive engine's reasoning will appear here — channel chosen, timing, format and why.
                </p>
              </div>
            </Card>
          )}

          <div className="p-4 rounded-xl bg-sky-50/60 border border-sky-100">
            <div className="flex gap-2">
              <Info size={14} className="text-sky-500 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-sky-700">
                The engine reads the recipient's latest context snapshot before each send.
                Throttle your network in DevTools to see deferral in action on Normal priority messages.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
