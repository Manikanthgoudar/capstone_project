"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.deliveryQueue = void 0;
exports.enqueueDelivery = enqueueDelivery;
exports.startWorker = startWorker;
const bullmq_1 = require("bullmq");
const ioredis_1 = __importDefault(require("ioredis"));
const config_1 = require("../config");
const deliveryService_1 = require("./deliveryService");
const connection = new ioredis_1.default(config_1.config.redisUrl, { maxRetriesPerRequest: null });
exports.deliveryQueue = new bullmq_1.Queue('delivery', {
    connection,
    defaultJobOptions: {
        attempts: 5,
        backoff: { type: 'exponential', delay: 30_000 },
        removeOnComplete: 100,
        removeOnFail: 500,
    },
});
async function enqueueDelivery(messageRecipientId, delay) {
    await exports.deliveryQueue.add('deliver', { messageRecipientId }, { delay: delay ?? 0 });
}
function startWorker(prisma) {
    const worker = new bullmq_1.Worker('delivery', async (job) => {
        await (0, deliveryService_1.deliverMessage)(prisma, job.data.messageRecipientId);
    }, { connection });
    worker.on('failed', (job, err) => {
        console.error(`[queue] Job ${job?.id} failed:`, err.message);
    });
    worker.on('completed', (job) => {
        console.log(`[queue] Job ${job.id} completed`);
    });
    return worker;
}
//# sourceMappingURL=queueService.js.map