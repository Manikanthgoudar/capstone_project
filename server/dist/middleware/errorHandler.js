"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ApiError = void 0;
exports.asyncHandler = asyncHandler;
exports.errorHandler = errorHandler;
class ApiError extends Error {
    status;
    details;
    constructor(status, message, details) {
        super(message);
        this.status = status;
        this.details = details;
    }
}
exports.ApiError = ApiError;
/** Wrap an async route handler so thrown errors are forwarded to Express errorHandler. */
function asyncHandler(fn) {
    return (req, res, next) => {
        Promise.resolve(fn(req, res, next)).catch(next);
    };
}
function errorHandler(err, _req, res, _next) {
    if (err instanceof ApiError) {
        res.status(err.status).json({
            error: err.message,
            details: err.details,
        });
        return;
    }
    // Prisma known errors
    const anyErr = err;
    if (anyErr.code === 'P2002') {
        res.status(409).json({ error: 'A record with these unique values already exists.' });
        return;
    }
    if (anyErr.code === 'P2025') {
        res.status(404).json({ error: 'Record not found.' });
        return;
    }
    console.error('Unhandled error:', err);
    res.status(500).json({ error: 'Internal server error' });
}
//# sourceMappingURL=errorHandler.js.map