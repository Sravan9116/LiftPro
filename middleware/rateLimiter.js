/**
 * LAVISH — Serverless-Compatible Lightweight In-Memory Rate Limiter
 * Protects public forms and authentication endpoints per client IP.
 */

function getClientIp(req) {
    const xff = req.headers && req.headers["x-forwarded-for"];
    if (xff) {
        return String(xff).split(",")[0].trim();
    }
    return req.ip || (req.socket && req.socket.remoteAddress) || "unknown";
}

function createRateLimiter({ windowMs = 15 * 60 * 1000, max = 60, message = "Too many requests. Please wait a moment and try again." } = {}) {
    const store = new Map();

    function pruneExpired(now) {
        if (store.size < 2000) return;
        for (const [key, entry] of store.entries()) {
            if (entry.resetAt <= now) store.delete(key);
        }
    }

    return function rateLimitMiddleware(req, res, next) {
        const now = Date.now();
        pruneExpired(now);

        const ip = getClientIp(req);
        const key = `${ip}:${req.baseUrl || ""}${req.path || ""}`;
        let entry = store.get(key);

        if (!entry || entry.resetAt <= now) {
            entry = { count: 1, resetAt: now + windowMs };
            store.set(key, entry);
        } else {
            entry.count += 1;
        }

        const remaining = Math.max(0, max - entry.count);
        res.setHeader("RateLimit-Limit", String(max));
        res.setHeader("RateLimit-Remaining", String(remaining));
        res.setHeader("RateLimit-Reset", String(Math.ceil((entry.resetAt - now) / 1000)));

        if (entry.count > max) {
            return res.status(429).json({
                success: false,
                code: "RATE_LIMITED",
                message,
                retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000))
            });
        }

        return next();
    };
}

module.exports = {
    createRateLimiter,
    getClientIp
};
