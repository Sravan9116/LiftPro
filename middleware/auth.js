const supabase = require("../config/supabase");

const ADMIN_ROLES = new Set(["Super Administrator", "Administrator"]);

async function loadPermissionsForUser(appUser, employee) {
    const permSet = new Set();
    if (appUser.role === "Super Administrator") {
        permSet.add("*:*");
        return permSet;
    }
    try {
        const rows = await supabase.rest("role_permissions", {
            query: `select=module_key,action_key,allowed&role_name=eq.${encodeURIComponent(appUser.role)}&allowed=eq.true`
        });
        for (const r of rows || []) {
            permSet.add(`${r.module_key}:${r.action_key}`);
        }
    } catch {
        // Fallback safely if RBAC table is pending migration on an un-migrated instance
        if (appUser.role === "Administrator") permSet.add("*:*");
    }

    // Apply per-employee permission overrides cleanly if configured by HR/Admin
    if (employee && employee.permissions_override && typeof employee.permissions_override === "object") {
        for (const [key, val] of Object.entries(employee.permissions_override)) {
            if (val === true) permSet.add(key);
            else if (val === false) permSet.delete(key);
        }
    }
    return permSet;
}

/**
 * Authenticates requests using a Supabase Auth Bearer JWT.
 * Retrieves authoritative profile, role, and RBAC permissions from Supabase PostgreSQL.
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
            if (appUser && !appUser.auth_user_id && authUser.id) {
                await supabase.rest("users", {
                    method: "PATCH",
                    query: `user_id=eq.${encodeURIComponent(appUser.user_id)}`,
                    body: { auth_user_id: authUser.id }
                }).catch(() => {});
                appUser.auth_user_id = authUser.id;
            }
        }

        if (!appUser) {
            return res.status(403).json({
                success: false,
                message: "Application profile not found. Please contact LAVISH Administration."
            });
        }

        if (appUser.account_status !== "Active") {
            return res.status(403).json({
                success: false,
                message: `Your account is ${appUser.account_status}. Access restricted.`
            });
        }

        req.authUser = authUser;
        req.accessToken = token;
        req.user = appUser;
        req.isAdmin = ADMIN_ROLES.has(appUser.role);
        req.isSuperAdmin = appUser.role === "Super Administrator";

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
            if (req.employee && ["Suspended", "Inactive", "Archived"].includes(req.employee.employee_status)) {
                return res.status(403).json({
                    success: false,
                    message: `Employee profile is ${req.employee.employee_status}. Access restricted.`
                });
            }
        }

        req.permissions = await loadPermissionsForUser(appUser, req.employee);
        req.hasPermission = (moduleKey, actionKey) => {
            if (appUser.role === "Super Administrator") return true;
            if (req.permissions.has("*:*")) return true;
            return req.permissions.has(`${moduleKey}:${actionKey}`) || req.permissions.has(`${moduleKey}:Manage`);
        };

        next();
    } catch (err) {
        const status = err.statusCode && err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 401;
        return res.status(status).json({
            success: false,
            message: err.message || "Invalid or Expired Session Token"
        });
    }
};

module.exports = auth;
module.exports.ADMIN_ROLES = ADMIN_ROLES;
module.exports.loadPermissionsForUser = loadPermissionsForUser;
