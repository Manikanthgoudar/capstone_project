export interface PushPayload {
    title: string;
    body: string;
    messageId?: string;
    recipientId?: string;
}
export declare function sendPushNotification(subscriptionJson: string, payload: PushPayload): Promise<void>;
//# sourceMappingURL=pushService.d.ts.map