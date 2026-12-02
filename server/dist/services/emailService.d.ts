export interface EmailOptions {
    to: string;
    subject: string;
    text: string;
    html?: string;
    messageId?: string;
    recipientId?: string;
}
export declare function resetTransport(): void;
export declare function sendEmail(opts: EmailOptions): Promise<void>;
/** Verify the SMTP connection (used by Settings test endpoint). */
export declare function verifySMTPConnection(): Promise<{
    ok: boolean;
    error?: string;
}>;
//# sourceMappingURL=emailService.d.ts.map