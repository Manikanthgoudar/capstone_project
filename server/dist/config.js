"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.config = void 0;
const dotenv_1 = __importDefault(require("dotenv"));
const path_1 = __importDefault(require("path"));
dotenv_1.default.config({ path: path_1.default.resolve(__dirname, '../.env') });
function require_env(key) {
    const val = process.env[key];
    if (!val)
        throw new Error(`Missing required env var: ${key}`);
    return val;
}
function optional_env(key, fallback = '') {
    return process.env[key] ?? fallback;
}
exports.config = {
    port: parseInt(optional_env('PORT', '4000')),
    nodeEnv: optional_env('NODE_ENV', 'development'),
    clientOrigin: optional_env('CLIENT_ORIGIN', 'http://localhost:5173'),
    jwtSecret: optional_env('JWT_SECRET', 'dev_secret_change_me'),
    jwtExpiresIn: optional_env('JWT_EXPIRES_IN', '7d'),
    bcryptRounds: parseInt(optional_env('BCRYPT_ROUNDS', '12')),
    databaseUrl: optional_env('DATABASE_URL'),
    redisUrl: optional_env('REDIS_URL', 'redis://localhost:6379'),
    vapid: {
        publicKey: optional_env('VAPID_PUBLIC_KEY'),
        privateKey: optional_env('VAPID_PRIVATE_KEY'),
        email: optional_env('VAPID_EMAIL', 'mailto:admin@example.com'),
        configured: !!(optional_env('VAPID_PUBLIC_KEY') && optional_env('VAPID_PRIVATE_KEY')),
    },
    smtp: {
        host: optional_env('SMTP_HOST'),
        port: parseInt(optional_env('SMTP_PORT', '587')),
        secure: optional_env('SMTP_SECURE', 'false') === 'true',
        user: optional_env('SMTP_USER'),
        pass: optional_env('SMTP_PASS'),
        from: optional_env('SMTP_FROM') ||
            (optional_env('SMTP_USER')
                ? `CAMD Framework <${optional_env('SMTP_USER')}>`
                : 'CAMD Framework <noreply@example.com>'),
        configured: !!(optional_env('SMTP_HOST') && optional_env('SMTP_USER') && optional_env('SMTP_PASS')),
    },
    twilio: {
        accountSid: optional_env('TWILIO_ACCOUNT_SID'),
        authToken: optional_env('TWILIO_AUTH_TOKEN'),
        fromNumber: optional_env('TWILIO_FROM_NUMBER'),
        configured: !!(optional_env('TWILIO_ACCOUNT_SID') &&
            optional_env('TWILIO_AUTH_TOKEN') &&
            optional_env('TWILIO_FROM_NUMBER')),
    },
};
//# sourceMappingURL=config.js.map