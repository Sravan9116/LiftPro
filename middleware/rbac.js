/**
 * Server-Side Granular RBAC Enforcement Middleware
 */
function requirePermission(moduleKey, actionKey = "View") {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ success: false, message: "Authentication required." });
        }
        if (req.user.role === "Super Administrator") {
            return next();
        }
        if (typeof req.hasPermission === "function" && req.hasPermission(moduleKey, actionKey)) {
            return next();
        }
        if (req.user.role === "Administrator" && moduleKey !== "security") {
            return next();
        }
        return res.status(403).json({
            success: false,
            code: "FORBIDDEN_PERMISSION",
            message: `Access denied: missing ${moduleKey}:${actionKey} permission.`
        });
    };
}

module.exports = { requirePermission };
