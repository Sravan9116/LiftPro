function getSupabaseUrl() {
    return (
        process.env.SUPABASE_URL
        || process.env.NEXT_PUBLIC_SUPABASE_URL
        || ""
    ).trim().replace(/\/+$/, "");
}

function getPublishableKey() {
    return (
        process.env.SUPABASE_PUBLISHABLE_KEY
        || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
        || process.env.SUPABASE_ANON_KEY
        || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
        || ""
    ).trim();
}

function getSecretKey() {
    return (
        process.env.SUPABASE_SECRET_KEY
        || process.env.SUPABASE_SERVICE_ROLE_KEY
        || ""
    ).trim();
}

function isJwtFormat(token) {
    return typeof token === "string" && token.startsWith("eyJ") && token.split(".").length === 3;
}

function isConfigured() {
    return Boolean(getSupabaseUrl() && getPublishableKey() && getSecretKey());
}

function isAuthConfigured() {
    return Boolean(getSupabaseUrl() && getPublishableKey());
}

function assertConfigured({ requireSecret = true } = {}) {
    if (!getSupabaseUrl()) {
        const err = new Error("SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) is not configured in environment variables.");
        err.statusCode = 503;
        err.code = "SUPABASE_NOT_CONFIGURED";
        throw err;
    }
    if (!getPublishableKey()) {
        const err = new Error("SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) is not configured in environment variables.");
        err.statusCode = 503;
        err.code = "SUPABASE_NOT_CONFIGURED";
        throw err;
    }
    if (requireSecret && !getSecretKey()) {
        const err = new Error("SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) is not configured in environment variables.");
        err.statusCode = 503;
        err.code = "SUPABASE_NOT_CONFIGURED";
        throw err;
    }
}

async function supabaseFetch(path, options = {}) {
    const {
        method = "GET",
        body = undefined,
        headers = {},
        useSecret = true,
        accessToken = null
    } = options;

    assertConfigured({ requireSecret: Boolean(useSecret) });

    const apiKey = useSecret ? getSecretKey() : getPublishableKey();

    // Supabase opaque keys (sb_publishable_* / sb_secret_*) use ONLY `apikey`,
    // whereas Authorization: Bearer is strictly for user JWTs or legacy eyJ* keys.
    const reqHeaders = {
        apikey: apiKey,
        ...headers
    };

    if (accessToken) {
        reqHeaders.Authorization = `Bearer ${accessToken}`;
    } else if (isJwtFormat(apiKey)) {
        reqHeaders.Authorization = `Bearer ${apiKey}`;
    }

    if (body !== undefined && !(body instanceof Buffer) && !(body instanceof Uint8Array) && !reqHeaders["Content-Type"]) {
        reqHeaders["Content-Type"] = "application/json";
    }

    const res = await fetch(`${getSupabaseUrl()}${path}`, {
        method,
        headers: reqHeaders,
        body: body !== undefined && typeof body === "object" && !(body instanceof Buffer) && !(body instanceof Uint8Array)
            ? JSON.stringify(body)
            : body
    });

    const text = await res.text();
    let data = null;
    if (text) {
        try {
            data = JSON.parse(text);
        } catch {
            data = text;
        }
    }

    if (!res.ok) {
        const msg = (data && (data.msg || data.message || data.error_description || data.error)) || `Supabase request failed (${res.status})`;
        const err = new Error(msg);
        err.statusCode = res.status;
        err.errorCode = data && (data.error_code || data.code || data.error);
        err.details = data;
        throw err;
    }

    return data;
}

/**
 * PostgREST helper using the server-side secret key (or a user JWT when provided).
 */
async function rest(table, { method = "GET", query = "", body = undefined, prefer = "return=representation", accessToken = null, count = false } = {}) {
    const qs = query ? (query.startsWith("?") ? query : `?${query}`) : "";
    const headers = {};
    const preferParts = [];
    if (prefer) preferParts.push(prefer);
    if (count) preferParts.push("count=exact");
    if (preferParts.length) headers.Prefer = preferParts.join(",");

    return supabaseFetch(`/rest/v1/${table}${qs}`, {
        method,
        body,
        headers,
        useSecret: !accessToken,
        accessToken
    });
}

/**
 * Verify a Supabase access token and return the auth user object.
 */
async function verifyAuthToken(accessToken) {
    assertConfigured({ requireSecret: false });
    if (!accessToken) {
        const err = new Error("Missing access token");
        err.statusCode = 401;
        throw err;
    }
    return supabaseFetch("/auth/v1/user", {
        method: "GET",
        useSecret: false,
        accessToken
    });
}

/**
 * Upload file bytes directly through server (recommended <= 4 MB).
 */
async function uploadToStorage(bucket, objectPath, buffer, contentType) {
    assertConfigured({ requireSecret: true });
    const encodedPath = objectPath.split("/").map(encodeURIComponent).join("/");
    await supabaseFetch(`/storage/v1/object/${bucket}/${encodedPath}`, {
        method: "POST",
        body: buffer,
        headers: {
            "Content-Type": contentType || "application/octet-stream",
            "x-upsert": "true"
        },
        useSecret: true
    });
    return { bucket, path: objectPath };
}

/**
 * Generate a direct client-to-Supabase Storage signed upload URL (bypasses Vercel 4.5 MB body cap).
 */
async function createSignedUploadUrl(bucket, objectPath) {
    assertConfigured({ requireSecret: true });
    const base = getSupabaseUrl();
    const encodedPath = objectPath.split("/").map(encodeURIComponent).join("/");
    const res = await supabaseFetch(`/storage/v1/object/upload/sign/${bucket}/${encodedPath}`, {
        method: "POST",
        headers: { "x-upsert": "true" },
        useSecret: true
    });
    const rel = res && res.url ? res.url : "";
    const fullUrl = rel.startsWith("http") ? rel : `${base}/storage/v1${rel.startsWith("/") ? rel : `/${rel}`}`;
    let token = res && res.token ? res.token : "";
    if (!token && fullUrl.includes("token=")) {
        try {
            token = new URL(fullUrl).searchParams.get("token") || "";
        } catch {
            // ignore URL parse fallback
        }
    }
    return { signedUrl: fullUrl, token, path: objectPath, bucket };
}

async function createSignedUrl(bucket, objectPath, expiresIn = 3600) {
    assertConfigured({ requireSecret: true });
    const base = getSupabaseUrl();
    const encodedPath = objectPath.split("/").map(encodeURIComponent).join("/");
    const res = await supabaseFetch(`/storage/v1/object/sign/${bucket}/${encodedPath}`, {
        method: "POST",
        body: { expiresIn },
        useSecret: true
    });
    return res && res.signedURL ? `${base}/storage/v1${res.signedURL}` : null;
}

function getPublicStorageUrl(bucket, objectPath) {
    const base = getSupabaseUrl();
    if (!base) return "";
    const encodedPath = objectPath.split("/").map(encodeURIComponent).join("/");
    return `${base}/storage/v1/object/public/${bucket}/${encodedPath}`;
}

module.exports = {
    get SUPABASE_URL() {
        return getSupabaseUrl();
    },
    get SUPABASE_PUBLISHABLE_KEY() {
        return getPublishableKey();
    },
    getSupabaseUrl,
    getPublishableKey,
    isConfigured,
    isAuthConfigured,
    supabaseFetch,
    rest,
    verifyAuthToken,
    uploadToStorage,
    createSignedUploadUrl,
    createSignedUrl,
    getPublicStorageUrl
};
