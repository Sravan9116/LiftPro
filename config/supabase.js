const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const SUPABASE_PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || "";
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY || "";

function isConfigured() {
    return Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY && SUPABASE_SECRET_KEY);
}

function assertConfigured() {
    if (!SUPABASE_URL) {
        const err = new Error("SUPABASE_URL is not configured in backend/.env");
        err.statusCode = 503;
        throw err;
    }
    if (!SUPABASE_SECRET_KEY) {
        const err = new Error("SUPABASE_SECRET_KEY is not configured in backend/.env");
        err.statusCode = 503;
        throw err;
    }
}

async function supabaseFetch(path, options = {}) {
    assertConfigured();
    const {
        method = "GET",
        body = undefined,
        headers = {},
        useSecret = true,
        accessToken = null
    } = options;

    const apiKey = useSecret ? SUPABASE_SECRET_KEY : SUPABASE_PUBLISHABLE_KEY;
    const authToken = accessToken || apiKey;

    const reqHeaders = {
        apikey: apiKey,
        Authorization: `Bearer ${authToken}`,
        ...headers
    };

    if (body !== undefined && !(body instanceof Buffer) && !(body instanceof Uint8Array) && !reqHeaders["Content-Type"]) {
        reqHeaders["Content-Type"] = "application/json";
    }

    const res = await fetch(`${SUPABASE_URL}${path}`, {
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
        err.details = data;
        throw err;
    }

    return data;
}

/**
 * Lightweight PostgREST helper using the server-side secret key (or a user JWT when needed).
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
    assertConfigured();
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
 * Storage helper for uploading files and generating signed URLs.
 */
async function uploadToStorage(bucket, objectPath, buffer, contentType) {
    assertConfigured();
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

async function createSignedUrl(bucket, objectPath, expiresIn = 3600) {
    assertConfigured();
    const encodedPath = objectPath.split("/").map(encodeURIComponent).join("/");
    const res = await supabaseFetch(`/storage/v1/object/sign/${bucket}/${encodedPath}`, {
        method: "POST",
        body: { expiresIn },
        useSecret: true
    });
    return res && res.signedURL ? `${SUPABASE_URL}/storage/v1${res.signedURL}` : null;
}

function getPublicStorageUrl(bucket, objectPath) {
    if (!SUPABASE_URL) return "";
    const encodedPath = objectPath.split("/").map(encodeURIComponent).join("/");
    return `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${encodedPath}`;
}

module.exports = {
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY,
    isConfigured,
    supabaseFetch,
    rest,
    verifyAuthToken,
    uploadToStorage,
    createSignedUrl,
    getPublicStorageUrl
};
