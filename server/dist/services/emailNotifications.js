"use strict";
// CAMD Gmail notifications
// - Every message sent is also delivered as an email to the recipient's real
//   email address (their original Gmail id).
// - The sender receives a notification email at their own registered address
//   when a message is dispatched, and when a recipient acknowledges.
Object.defineProperty(exports, "__esModule", { value: true });
exports.emailNotificationsEnabled = emailNotificationsEnabled;
exports.emailRecipientCopy = emailRecipientCopy;
exports.notifySenderOfSend = notifySenderOfSend;
exports.notifySenderOfAcknowledgement = notifySenderOfAcknowledgement;
const emailService_1 = require("./emailService");
const config_1 = require("../config");
function emailNotificationsEnabled() {
    return config_1.config.smtp.configured;
}
async function recordEvent(prisma, messageRecipientId, type, detail) {
    await prisma.assuranceEvent.create({
        data: { messageRecipientId, type, detail, isSystemReceipt: true },
    }).catch(() => { });
}
function escapeHtml(s) {
    return s
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}
/** Send the message body to the recipient's real email address (e.g. their Gmail). */
async function emailRecipientCopy(prisma, messageRecipientId) {
    if (!emailNotificationsEnabled())
        return false;
    const mr = await prisma.messageRecipient.findUnique({
        where: { id: messageRecipientId },
        include: { message: { include: { sender: true } }, recipient: true },
    });
    if (!mr)
        return false;
    // Skip demo placeholder accounts (no real mailbox behind them)
    if (mr.recipient.email.endsWith('@camd.io'))
        return false;
    const sender = mr.message.sender;
    try {
        await (0, emailService_1.sendEmail)({
            to: mr.recipient.email,
            subject: `[CAMD] ${mr.message.subject}`,
            text: `${mr.message.body}\n\n— ${sender.name} (via CAMD Framework)`,
            html: `
        <div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:auto">
          <div style="background:#14b8a6;color:#fff;padding:14px 20px;border-radius:12px 12px 0 0">
            <b>CAMD</b> — message from ${escapeHtml(sender.name)}
          </div>
          <div style="border:1px solid #e2e8f0;border-top:none;border-radius:0 0 12px 12px;padding:20px">
            <h2 style="margin:0 0 12px;font-size:18px;color:#1e293b">${escapeHtml(mr.message.subject)}</h2>
            <p style="white-space:pre-wrap;color:#334155">${escapeHtml(mr.message.body)}</p>
            <hr style="border:none;border-top:1px solid #e2e8f0;margin:16px 0" />
            <p style="font-size:12px;color:#64748b">
              Priority: ${mr.message.priority}${mr.message.requireAcknowledgement ? ' · Acknowledgement requested' : ''}
            </p>
          </div>
        </div>`,
            messageId: mr.messageId,
            recipientId: mr.recipientId,
        });
        await prisma.deliveryAttempt.create({
            data: {
                messageRecipientId,
                attemptNumber: mr.retryCount + 1,
                channel: 'EMAIL',
                outcome: 'SUCCESS',
                durationMs: 0,
            },
        }).catch(() => { });
        await recordEvent(prisma, messageRecipientId, 'EMAIL_COPY_SENT', `Email copy delivered to ${mr.recipient.email} (recipient's real inbox).`);
        return true;
    }
    catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        await prisma.deliveryAttempt.create({
            data: {
                messageRecipientId,
                attemptNumber: mr.retryCount + 1,
                channel: 'EMAIL',
                outcome: 'FAILURE',
                errorMessage: `Email copy failed: ${msg}`,
                durationMs: 0,
            },
        }).catch(() => { });
        await recordEvent(prisma, messageRecipientId, 'EMAIL_COPY_FAILED', `Email copy to ${mr.recipient.email} failed: ${msg}`);
        return false;
    }
}
/** Notify the sender at their own registered email that the message was dispatched. */
async function notifySenderOfSend(prisma, messageRecipientId) {
    if (!emailNotificationsEnabled())
        return false;
    const mr = await prisma.messageRecipient.findUnique({
        where: { id: messageRecipientId },
        include: { message: { include: { sender: true } }, recipient: true },
    });
    if (!mr)
        return false;
    try {
        await (0, emailService_1.sendEmail)({
            to: mr.message.sender.email,
            subject: `[CAMD] Delivered notification: "${mr.message.subject}"`,
            text: `Your message "${mr.message.subject}" has been dispatched to ${mr.recipient.name} ` +
                `(${mr.recipient.email}) via ${mr.channel ?? 'IN_APP'}.\n\n` +
                `An email copy has also been sent to the recipient's inbox.\n\n— CAMD Framework`,
            html: `
        <div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:auto">
          <div style="background:#14b8a6;color:#fff;padding:14px 20px;border-radius:12px 12px 0 0">
            <b>CAMD</b> — delivery notification
          </div>
          <div style="border:1px solid #e2e8f0;border-top:none;border-radius:0 0 12px 12px;padding:20px">
            <p style="color:#334155">Your message</p>
            <p style="font-weight:600;color:#1e293b">"${escapeHtml(mr.message.subject)}"</p>
            <p style="color:#334155">
              has been dispatched to <b>${escapeHtml(mr.recipient.name)}</b>
              (${escapeHtml(mr.recipient.email)}) via ${escapeHtml(mr.channel ?? 'IN_APP')},
              and an email copy was sent to the recipient's inbox.
            </p>
          </div>
        </div>`,
        });
        await recordEvent(prisma, messageRecipientId, 'SENDER_NOTIFIED', `Sender notified at ${mr.message.sender.email} that the message was dispatched.`);
        return true;
    }
    catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        await recordEvent(prisma, messageRecipientId, 'SENDER_NOTIFY_FAILED', `Sender email notification failed: ${msg}`);
        return false;
    }
}
/** Notify the sender by email when a recipient acknowledges a message. */
async function notifySenderOfAcknowledgement(prisma, messageRecipientId, response, note) {
    if (!emailNotificationsEnabled())
        return false;
    const mr = await prisma.messageRecipient.findUnique({
        where: { id: messageRecipientId },
        include: { message: { include: { sender: true } }, recipient: true },
    });
    if (!mr)
        return false;
    if (mr.recipient.email.endsWith('@camd.io'))
        return false; // demo placeholder
    try {
        await (0, emailService_1.sendEmail)({
            to: mr.message.sender.email,
            subject: `[CAMD] ${mr.recipient.name} acknowledged: "${mr.message.subject}"`,
            text: `${mr.recipient.name} (${mr.recipient.email}) responded "${response.replace(/_/g, ' ')}"` +
                `${note ? `\n\nNote: ${note}` : ''}\n\n— CAMD Framework`,
            html: `
        <div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:auto">
          <div style="background:#14b8a6;color:#fff;padding:14px 20px;border-radius:12px 12px 0 0">
            <b>CAMD</b> — acknowledgement notification
          </div>
          <div style="border:1px solid #e2e8f0;border-top:none;border-radius:0 0 12px 12px;padding:20px">
            <p style="color:#334155">
              <b>${escapeHtml(mr.recipient.name)}</b> (${escapeHtml(mr.recipient.email)}) acknowledged
              "${escapeHtml(mr.message.subject)}" with the response:
            </p>
            <p style="font-weight:600;color:#0d9488">${escapeHtml(response.replace(/_/g, ' '))}</p>
            ${note ? `<p style="color:#334155;border-left:3px solid #14b8a6;padding-left:10px">"${escapeHtml(note)}"</p>` : ''}
            <p style="font-size:12px;color:#64748b">This is the recipient's explicit response — not proof the promised action was performed.</p>
          </div>
        </div>`,
        });
        return true;
    }
    catch {
        return false;
    }
}
//# sourceMappingURL=emailNotifications.js.map