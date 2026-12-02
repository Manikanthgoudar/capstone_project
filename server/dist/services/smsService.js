"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendSms = sendSms;
const config_1 = require("../config");
const twilio_1 = __importDefault(require("twilio"));
async function sendSms(to, body) {
    if (!config_1.config.twilio.configured) {
        throw new Error('Twilio not configured');
    }
    const client = (0, twilio_1.default)(config_1.config.twilio.accountSid, config_1.config.twilio.authToken);
    await client.messages.create({
        body,
        from: config_1.config.twilio.fromNumber,
        to,
    });
}
//# sourceMappingURL=smsService.js.map