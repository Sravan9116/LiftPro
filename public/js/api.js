/**
 * LAVISH Unified API Client
 */
(function (global) {
    const TOKEN_KEY = "lavish_access_token";
    const REFRESH_KEY = "lavish_refresh_token";
    const USER_KEY = "lavish_user";
    const PROFILE_KEY = "lavish_profile";

    function getToken() {
        return localStorage.getItem(TOKEN_KEY) || localStorage.getItem("token") || "";
    }

    function setSession({ access_token, refresh_token, user, profile }) {
        if (access_token) {
            localStorage.setItem(TOKEN_KEY, access_token);
            localStorage.setItem("token", access_token);
        }
        if (refresh_token) localStorage.setItem(REFRESH_KEY, refresh_token);
        if (user) {
            localStorage.setItem(USER_KEY, JSON.stringify(user));
            localStorage.setItem("user", JSON.stringify(user));
        }
        if (profile !== undefined) {
            localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
        }
    }

    function clearSession() {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(REFRESH_KEY);
        localStorage.removeItem(USER_KEY);
        localStorage.removeItem(PROFILE_KEY);
        localStorage.removeItem("token");
        localStorage.removeItem("user");
    }

    function getStoredUser() {
        try {
            const raw = localStorage.getItem(USER_KEY) || localStorage.getItem("user");
            return raw ? JSON.parse(raw) : null;
        } catch {
            return null;
        }
    }

    async function request(path, options = {}) {
        const { method = "GET", body = null, isFormData = false, auth = true } = options;
        const headers = {};
        if (!isFormData && body !== null) {
            headers["Content-Type"] = "application/json";
        }
        if (auth) {
            const token = getToken();
            if (token) headers["Authorization"] = `Bearer ${token}`;
        }

        const res = await fetch(path.startsWith("/") ? path : `/api/${path}`, {
            method,
            headers,
            body: body === null ? undefined : (isFormData ? body : JSON.stringify(body))
        });

        const data = await res.json().catch(() => ({ success: false, message: "Invalid server response" }));
        if (!res.ok) {
            const err = new Error(data.message || `Request failed (${res.status})`);
            err.status = res.status;
            err.data = data;
            throw err;
        }
        return data;
    }

    global.LavishAPI = {
        getToken,
        setSession,
        clearSession,
        getStoredUser,
        request,
        get: (p, opts = {}) => request(p, { ...opts, method: "GET" }),
        post: (p, body, opts = {}) => request(p, { ...opts, method: "POST", body }),
        put: (p, body, opts = {}) => request(p, { ...opts, method: "PUT", body }),
        patch: (p, body, opts = {}) => request(p, { ...opts, method: "PATCH", body }),
        del: (p, opts = {}) => request(p, { ...opts, method: "DELETE" }),
        upload: (p, formData) => request(p, { method: "POST", body: formData, isFormData: true })
    };
})(window);
