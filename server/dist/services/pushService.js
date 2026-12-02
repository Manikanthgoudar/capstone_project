"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendPushNotification = sendPushNotification;
const web_push_1 = __importDefault(require("web-push"));
const config_1 = require("../config");
let initialized = false;
function ensureInit() {
    if (!initialized && config_1.config.vapid.configured) {
        web_push_1.default.setVapidDetails(config_1.config.vapid.email, config_1.config.vapid.publicKey, config_1.config.vapid.privateKey);
        initialized = true;
    }
}
async function sendPushNotification(subscriptionJson, payload) {
    if (!config_1.config.vapid.configured) {
        throw new Error('VAPID not configured');
    }
    ensureInit();
    const subscription = JSON.parse(subscriptionJson);
    await web_push_1.default.sendNotification(subscription, JSON.stringify(payload));
}
//# sourceMappingURL=pushService.js.map