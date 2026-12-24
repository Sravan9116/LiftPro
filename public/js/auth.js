/**
 * LAVISH Authentication & Session Guard Module
 */
(function (global) {
    const ROLE_PATHS = {
        "Super Administrator": "/pages/admin/admin-dashboard.html",
        Administrator: "/pages/admin/admin-dashboard.html",
        Employee: "/pages/employee/employee-dashboard.html",
        Customer: "/pages/user/user-dashboard.html"
    };

    async function restoreSession() {
        const client = await global.LavishSupabase.getClient();
        if (client) {
            const { data } = await client.auth.getSession();
            if (data && data.session) {
                global.LavishAPI.setSession({
                    access_token: data.session.access_token,
                    refresh_token: data.session.refresh_token
                });
            } else {
                const storedAccess = global.LavishAPI.getToken();
                const storedRefresh = localStorage.getItem("lavish_refresh_token");
                if (storedAccess && storedRefresh) {
                    await client.auth.setSession({
                        access_token: storedAccess,
                        refresh_token: storedRefresh
                    }).catch(() => {});
                }
            }
        }

        const token = global.LavishAPI.getToken();
        if (!token) return null;

        try {
            const me = await global.LavishAPI.get("/api/auth/me");
            if (me && me.success && me.user) {
                global.LavishAPI.setSession({
                    user: me.user,
                    profile: me.customer || me.employee || null
                });
                if (Array.isArray(me.permissions)) {
                    localStorage.setItem("lavish_permissions", JSON.stringify(me.permissions));
                }
                return me;
            }
        } catch {
            global.LavishAPI.clearSession();
        }
        return null;
    }

    async function requireAuth(allowedRoles = []) {
        const session = await restoreSession();
        if (!session || !session.user) {
            window.location.href = "/pages/login.html";
            return null;
        }
        const normalizedAllowed = allowedRoles.includes("Administrator") && !allowedRoles.includes("Super Administrator")
            ? ["Super Administrator", ...allowedRoles]
            : allowedRoles;

        if (normalizedAllowed.length && !normalizedAllowed.includes(session.user.role)) {
            window.location.href = ROLE_PATHS[session.user.role] || "/pages/login.html";
            return null;
        }
        return session;
    }

    async function login(email, password) {
        const data = await global.LavishAPI.post("/api/auth/login", { email, password }, { auth: false });
        global.LavishAPI.setSession({
            access_token: data.access_token,
            refresh_token: data.refresh_token,
            user: data.user,
            profile: data.profile
        });
        if (Array.isArray(data.permissions)) {
            localStorage.setItem("lavish_permissions", JSON.stringify(data.permissions));
        }

        const client = await global.LavishSupabase.getClient();
        if (client && data.access_token && data.refresh_token) {
            await client.auth.setSession({
                access_token: data.access_token,
                refresh_token: data.refresh_token
            }).catch(() => {});
        }
        return data;
    }

    async function registerCustomer(payload) {
        return global.LavishAPI.post("/api/auth/register", payload, { auth: false });
    }

    async function verifyOtp(payload) {
        return global.LavishAPI.post("/api/auth/verify-otp", payload, { auth: false });
    }

    async function resendVerification(email, type = "signup") {
        return global.LavishAPI.post("/api/auth/resend-verification", { email, type }, { auth: false });
    }

    async function loginWithGoogle() {
        const client = await global.LavishSupabase.getClient();
        if (!client) {
            throw new Error("Supabase configuration is unavailable on the server.");
        }
        const cfg = await global.LavishSupabase.loadConfig();
        const origin = (cfg && cfg.siteUrl && !/localhost|127\.0\.0\.1/i.test(window.location.hostname))
            ? cfg.siteUrl
            : window.location.origin;
        const redirectTo = `${origin.replace(/\/+$/, "")}/pages/login.html`;

        const { error } = await client.auth.signInWithOAuth({
            provider: "google",
            options: {
                redirectTo,
                queryParams: {
                    access_type: "offline",
                    prompt: "select_account"
                }
            }
        });
        if (error) throw error;
    }

    async function handleOAuthCallbackIfPresent() {
        const client = await global.LavishSupabase.getClient();
        if (!client) return null;

        const search = new URLSearchParams(window.location.search);
        const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
        const errDesc = hash.get("error_description") || search.get("error_description");
        if (errDesc) {
            throw new Error(errDesc);
        }

        const hasCode = search.has("code");
        const hasHashToken = hash.has("access_token");
        if (!hasCode && !hasHashToken) return null;

        // Try existing auto-detected session first to avoid double-consuming PKCE code
        let { data } = await client.auth.getSession();
        if ((!data || !data.session) && hasCode) {
            const exchanged = await client.auth.exchangeCodeForSession(search.get("code"));
            if (exchanged.error) throw exchanged.error;
            data = exchanged.data;
        } else if ((!data || !data.session) && hasHashToken) {
            const accessToken = hash.get("access_token");
            const refreshToken = hash.get("refresh_token") || "";
            if (accessToken && refreshToken) {
                const setRes = await client.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
                if (!setRes.error) data = setRes.data;
            }
        }

        if (data && data.session) {
            global.LavishAPI.setSession({
                access_token: data.session.access_token,
                refresh_token: data.session.refresh_token
            });
            const syncRes = await global.LavishAPI.post("/api/auth/oauth/sync", {});
            global.LavishAPI.setSession({
                user: syncRes.user,
                profile: syncRes.profile || null
            });
            if (Array.isArray(syncRes.permissions)) {
                localStorage.setItem("lavish_permissions", JSON.stringify(syncRes.permissions));
            }
            // Strip OAuth params cleanly from browser address bar
            if (window.history && window.history.replaceState) {
                window.history.replaceState({}, document.title, window.location.pathname);
            }
            return syncRes;
        }
        return null;
    }

    async function logout() {
        const client = await global.LavishSupabase.getClient();
        if (client) {
            await client.auth.signOut().catch(() => {});
        }
        if (global.LavishRealtime && typeof global.LavishRealtime.cleanup === "function") {
            global.LavishRealtime.cleanup();
        }
        localStorage.removeItem("lavish_permissions");
        global.LavishAPI.clearSession();
        window.location.href = "/pages/login.html";
    }

    function hasPermission(moduleKey, actionKey = "View") {
        const user = global.LavishAPI.getStoredUser();
        if (!user) return false;
        if (user.role === "Super Administrator") return true;
        try {
            const perms = JSON.parse(localStorage.getItem("lavish_permissions") || "[]");
            return perms.includes("*:*") || perms.includes(`${moduleKey}:${actionKey}`) || perms.includes(`${moduleKey}:Manage`);
        } catch {
            return user.role === "Administrator" && moduleKey !== "security";
        }
    }

    global.LavishAuth = {
        ROLE_PATHS,
        restoreSession,
        requireAuth,
        login,
        registerCustomer,
        verifyOtp,
        resendVerification,
        loginWithGoogle,
        handleOAuthCallbackIfPresent,
        logout,
        hasPermission
    };
})(window);
