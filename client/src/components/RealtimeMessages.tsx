import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, MessageSquare, X, ShieldQuestion } from 'lucide-react';
import { useSocket } from '../hooks/useSocket';

interface Toast {
  id: number;
  kind: 'message' | 'ack' | 'reminder';
  title: string;
  body: string;
  messageRecipientId?: string;
}

let nextId = 1;

/**
 * Realtime delivery layer:
 * - Receives new messages while the recipient is online, marks them delivered.
 * - Notifies senders when a recipient acknowledges.
 * - Notifies recipients of manual acknowledgement reminders.
 * Rendered once inside AppLayout so it stays active on every page.
 */
export function RealtimeMessages() {
  const { socket } = useSocket();
  const navigate = useNavigate();
  const [toasts, setToasts] = useState<Toast[]>([]);

  const push = (t: Omit<Toast, 'id'>) => {
    const id = nextId++;
    setToasts((prev) => [...prev.slice(-3), { ...t, id }]);
    setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), 8000);
  };

  useEffect(() => {
    if (!socket) return;

    const onNewMessage = (m: { messageRecipientId: string; subject: string; from: string; body: string }) => {
      // Confirm delivery back to the server (system receipt)
      socket.emit('message:delivered', { messageRecipientId: m.messageRecipientId });
      push({
        kind: 'message',
        title: `New message from ${m.from}`,
        body: m.subject,
        messageRecipientId: m.messageRecipientId,
      });
    };

    const onAckUpdate = (a: { response: string }) => {
      push({
        kind: 'ack',
        title: 'Message acknowledged',
        body: `A recipient responded: ${a.response.replace(/_/g, ' ').toLowerCase()}.`,
      });
    };

    const onReminder = (r: { subject: string; from: string }) => {
      push({
        kind: 'reminder',
        title: 'Acknowledgement reminder',
        body: `${r.from} asks you to acknowledge "${r.subject}".`,
      });
    };

    socket.on('message:new', onNewMessage);
    socket.on('ack:update', onAckUpdate);
    socket.on('ack:reminder', onReminder);
    return () => {
      socket.off('message:new', onNewMessage);
      socket.off('ack:update', onAckUpdate);
      socket.off('ack:reminder', onReminder);
    };
  }, [socket]);

  if (!toasts.length) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 space-y-2 w-80 max-w-[calc(100vw-2rem)]" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="bg-white rounded-2xl border border-teal-100 shadow-lg p-4 flex items-start gap-3 animate-fadeIn"
        >
          <div className="w-9 h-9 rounded-xl bg-teal-50 flex items-center justify-center flex-shrink-0">
            {t.kind === 'ack' ? (
              <MessageSquare size={17} className="text-teal-600" />
            ) : t.kind === 'reminder' ? (
              <ShieldQuestion size={17} className="text-amber-500" />
            ) : (
              <Bell size={17} className="text-teal-600" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold text-slate-800">{t.title}</div>
            <div className="text-xs text-slate-500 mt-0.5 truncate">{t.body}</div>
            <button
              onClick={() => {
                setToasts((prev) => prev.filter((x) => x.id !== t.id));
                navigate('/app/assurance');
              }}
              className="mt-1.5 text-xs font-medium text-teal-600 hover:text-teal-700 hover:underline"
            >
              Open Message Assurance →
            </button>
          </div>
          <button
            onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
            className="p-1 rounded-lg text-slate-300 hover:text-slate-500 flex-shrink-0"
            aria-label="Dismiss notification"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
