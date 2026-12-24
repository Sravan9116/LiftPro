/**
 * LAVISH — Centralized Production URL & Origin Configuration
 *
 * Resolution Priority:
 *  1. Explicitly configured process.env.FRONTEND_URL
 *  2. Vercel system env process.env.VERCEL_PROJECT_PRODUCTION_URL (HTTPS)
 *  3. Vercel preview env process.env.VERCEL_URL (HTTPS)
 *  4. Validated incoming HTTPS host header (or HTTP localhost strictly in local dev)
 */

function isProductionRuntime() {
    return process.env.NODE_ENV === "production" || process.env.VERCEL === "1";
}

function isLocalHostname(hostname) {
    if (!hostname) return false;
    const h = String(hostname).toLowerCase();
    return h === "localhost" || h === "127.0.0.1" || h === "::1";
}

function normalizeAndValidateUrl(rawUrl, { allowLocal = false } = {}) {
    if (!rawUrl || typeof rawUrl !== "string") return null;
    const trimmed = rawUrl.trim().replace(/\/+$/, "");
    if (!trimmed) return null;

    const withScheme = /^https?:\/\//i.test(trimmed)
        ? trimmed
        : `${isLocalHostname(trimmed.split(":")[0]) ? "http" : "https"}://${trimmed}`;

    let parsed;
    try {
        parsed = new URL(withScheme);
    } catch {
        return null;
    }

    if (!parsed.hostname) return null;
    if (isLocalHostname(parsed.hostname) && !allowLocal) {
        return null;
    }
    if (!isLocalHostname(parsed.hostname) && parsed.protocol !== "https:" && isProductionRuntime()) {
        parsed.protocol = "https:";
    }

    return parsed.origin;
}

function getRequestOrigin(req, { allowLocal = false } = {}) {
    if (!req || !req.headers) return null;
    const rawHost = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
    if (!rawHost) return null;

    const protoHeader = String(req.headers["x-forwarded-proto"] || req.protocol || "https").split(",")[0].trim().toLowerCase();
    const scheme = isLocalHostname(rawHost.split(":")[0]) && protoHeader === "http" ? "http" : "https";
    return normalizeAndValidateUrl(`${scheme}://${rawHost}`, { allowLocal });
}

function getPublicSiteUrl(req, { required = false } = {}) {
    const prod = isProductionRuntime();
    const allowLocal = !prod;

    // 1. Explicit FRONTEND_URL
    if (process.env.FRONTEND_URL) {
        const explicit = normalizeAndValidateUrl(process.env.FRONTEND_URL, { allowLocal });
        if (explicit) return explicit;
        if (prod && required) {
            throw new Error("Invalid production FRONTEND_URL: localhost URLs and malformed domains are not permitted in production.");
        }
    }

    // 2. Vercel Project Production Domain
    if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
        const vercelProd = normalizeAndValidateUrl(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`, { allowLocal: false });
        if (vercelProd) return vercelProd;
    }

    // 3. Vercel Deployment URL (Preview / Staging)
    if (process.env.VERCEL_URL) {
        const vercelUrl = normalizeAndValidateUrl(`https://${process.env.VERCEL_URL}`, { allowLocal: false });
        if (vercelUrl) return vercelUrl;
    }

    // 4. Validated Request Origin (never accepts localhost in production)
    const reqOrigin = getRequestOrigin(req, { allowLocal });
    if (reqOrigin) return reqOrigin;

    // 5. Local Development Fallback strictly guarded
    if (!prod) {
        return `http://localhost:${process.env.PORT || 5000}`;
    }

    if (required) {
        throw new Error("Production site URL could not be resolved. Set FRONTEND_URL in Vercel Environment Variables.");
    }
    return null;
}

function buildRedirectUrl(pathname, req) {
    const baseUrl = getPublicSiteUrl(req, { required: true });
    const cleanPath = String(pathname || "/").startsWith("/") ? String(pathname) : `/${pathname}`;
    return `${baseUrl}${cleanPath}`;
}

function getAllowedOrigins(req) {
    const origins = new Set();
    const prod = isProductionRuntime();
    const candidates = [
        process.env.FRONTEND_URL,
        process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : null,
        process.env.VERCEL_BRANCH_URL ? `https://${process.env.VERCEL_BRANCH_URL}` : null,
        process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null
    ];

    for (const c of candidates) {
        const u = normalizeAndValidateUrl(c, { allowLocal: !prod });
        if (u) origins.add(u);
    }

    const reqOrigin = getRequestOrigin(req, { allowLocal: !prod });
    if (reqOrigin) origins.add(reqOrigin);

    if (!prod) {
        const port = process.env.PORT || 5000;
        origins.add(`http://localhost:${port}`);
        origins.add(`http://127.0.0.1:${port}`);
    }

    return origins;
}

module.exports = {
    isProductionRuntime,
    isLocalHostname,
    normalizeAndValidateUrl,
    getPublicSiteUrl,
    buildRedirectUrl,
    getAllowedOrigins
};
