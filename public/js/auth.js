/**
 * LAVISH Authentication & Session Guard Module
 */
(function (global) {
    const ROLE_PATHS = {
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
        if (allowedRoles.length && !allowedRoles.includes(session.user.role)) {
            window.location.href = ROLE_PATHS[session.user.role] || "/pages/login.html";
            return null;
        }
        return session;
    }

    async function login(email, password, role) {
        const data = await global.LavishAPI.post("/api/auth/login", { email, password, role }, { auth: false });
        global.LavishAPI.setSession({
            access_token: data.access_token,
            refresh_token: data.refresh_token,
            user: data.user,
            profile: data.profile
        });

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
            throw new Error("Supabase public configuration is missing on the server.");
        }
        const redirectTo = `${window.location.origin}/pages/login.html`;
        const { error } = await client.auth.signInWithOAuth({
            provider: "google",
            options: { redirectTo }
        });
        if (error) throw error;
    }

    async function handleOAuthCallbackIfPresent() {
        const client = await global.LavishSupabase.getClient();
        if (!client) return null;

        const hasOAuthParams = window.location.hash.includes("access_token") || window.location.search.includes("code=");
        if (!hasOAuthParams) return null;

        if (window.location.search.includes("code=")) {
            const code = new URLSearchParams(window.location.search).get("code");
            if (code) {
                await client.auth.exchangeCodeForSession(code).catch(() => {});
            }
        }

        const { data } = await client.auth.getSession();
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
        global.LavishAPI.clearSession();
        window.location.href = "/pages/login.html";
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
        logout
    };
})(window);
