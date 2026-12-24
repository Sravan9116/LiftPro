/**
 * LAVISH Frontend Supabase Client Loader
 * Uses ONLY public configuration (SUPABASE_URL + SUPABASE_PUBLISHABLE_KEY).
 * Never exposes secret/service-role keys in frontend JavaScript.
 */
(function (global) {
    let cachedConfig = null;
    let supabaseClient = null;

    async function loadConfig() {
        if (cachedConfig) return cachedConfig;

        // Allow static deployment override via window.LAVISH_ENV if present
        if (global.LAVISH_ENV && global.LAVISH_ENV.SUPABASE_URL && global.LAVISH_ENV.SUPABASE_PUBLISHABLE_KEY) {
            cachedConfig = {
                supabaseConfigured: true,
                supabaseUrl: global.LAVISH_ENV.SUPABASE_URL,
                supabasePublishableKey: global.LAVISH_ENV.SUPABASE_PUBLISHABLE_KEY,
                razorpayKeyId: global.LAVISH_ENV.RAZORPAY_KEY_ID || ""
            };
            return cachedConfig;
        }

        try {
            const res = await fetch("/api/public/config");
            if (res.ok) {
                cachedConfig = await res.json();
                return cachedConfig;
            }
        } catch {
            // Static file open without Express backend
        }

        cachedConfig = {
            supabaseConfigured: false,
            supabaseUrl: "",
            supabasePublishableKey: "sb_publishable_yd0ua86r_llJfJBJfrVk-g_Eg3Z2VQB",
            razorpayKeyId: ""
        };
        return cachedConfig;
    }

    async function getClient() {
        if (supabaseClient) return supabaseClient;
        const cfg = await loadConfig();
        if (!cfg.supabaseConfigured || !cfg.supabaseUrl || !cfg.supabasePublishableKey) {
            return null;
        }
        if (global.supabase && typeof global.supabase.createClient === "function") {
            supabaseClient = global.supabase.createClient(cfg.supabaseUrl, cfg.supabasePublishableKey, {
                auth: {
                    persistSession: true,
                    autoRefreshToken: true,
                    detectSessionInUrl: true
                }
            });
        }
        return supabaseClient;
    }

    global.LavishSupabase = {
        loadConfig,
        getClient
    };
})(window);
