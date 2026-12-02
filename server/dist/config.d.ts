export declare const config: {
    port: number;
    nodeEnv: string;
    clientOrigin: string;
    jwtSecret: string;
    jwtExpiresIn: string;
    bcryptRounds: number;
    databaseUrl: string;
    redisUrl: string;
    vapid: {
        publicKey: string;
        privateKey: string;
        email: string;
        configured: boolean;
    };
    smtp: {
        host: string;
        port: number;
        secure: boolean;
        user: string;
        pass: string;
        from: string;
        configured: boolean;
    };
    twilio: {
        accountSid: string;
        authToken: string;
        fromNumber: string;
        configured: boolean;
    };
};
//# sourceMappingURL=config.d.ts.map