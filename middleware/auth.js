const supabase = require("../config/supabase");

/**
 * Authenticates requests using a Supabase Auth Bearer JWT.
 * Fetches the authoritative application profile & role from public.users.
 */
const auth = async (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({
            success: false,
            message: "Access Denied. No Token Provided."
        });
    }

    const token = authHeader.split(" ")[1];

    try {
        const authUser = await supabase.verifyAuthToken(token);
        const rows = await supabase.rest("users", {
            query: `select=*&auth_user_id=eq.${encodeURIComponent(authUser.id)}&limit=1`
        });

        let appUser = rows && rows[0];
        if (!appUser && authUser.email) {
            const byEmail = await supabase.rest("users", {
                query: `select=*&email=eq.${encodeURIComponent(authUser.email.toLowerCase())}&limit=1`
            });
            appUser = byEmail && byEmail[0];
        }

        if (!appUser) {
            return res.status(403).json({
                success: false,
                message: "Application profile not found. Contact support."
            });
        }

        if (appUser.account_status !== "Active") {
            return res.status(403).json({
                success: false,
                message: `Account is ${appUser.account_status}. Access restricted.`
            });
        }

        req.authUser = authUser;
        req.accessToken = token;
        req.user = appUser;

        if (appUser.role === "Customer") {
            const cust = await supabase.rest("customers", {
                query: `select=*&user_id=eq.${encodeURIComponent(appUser.user_id)}&limit=1`
            });
            req.customer = cust && cust[0] ? cust[0] : null;
        } else if (appUser.role === "Employee") {
            const emp = await supabase.rest("employees", {
                query: `select=*&user_id=eq.${encodeURIComponent(appUser.user_id)}&limit=1`
            });
            req.employee = emp && emp[0] ? emp[0] : null;
        }

        next();
    } catch (err) {
        const status = err.statusCode && err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 401;
        return res.status(status).json({
            success: false,
            message: err.message || "Invalid or Expired Token"
        });
    }
};

module.exports = auth;
