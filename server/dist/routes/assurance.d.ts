import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
export type AckResponse = 'RECEIVED' | 'UNDERSTOOD' | 'WILL_DO' | 'NEED_CLARIFICATION';
export declare const ACK_RESPONSES: AckResponse[];
export declare const acknowledgeSchema: z.ZodObject<{
    response: z.ZodEnum<{
        RECEIVED: "RECEIVED";
        UNDERSTOOD: "UNDERSTOOD";
        WILL_DO: "WILL_DO";
        NEED_CLARIFICATION: "NEED_CLARIFICATION";
    }>;
    note: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare function assuranceRoutes(prisma: PrismaClient): Router;
//# sourceMappingURL=assurance.d.ts.map