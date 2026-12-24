const supabase = require("../config/supabase");

const ROLE_DASHBOARD = {
    Administrator: "/pages/admin/admin-dashboard.html",
    Employee: "/pages/employee/employee-dashboard.html",
    Customer: "/pages/user/user-dashboard.html"
};

exports.login = async (req, res) => {
    try {
        const { email, password, role } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Email and password are required."
            });
        }

        const normalizedEmail = String(email).trim().toLowerCase();

        // Authenticate via Supabase Auth
        const authData = await supabase.supabaseFetch("/auth/v1/token?grant_type=password", {
            method: "POST",
            useSecret: false,
            body: {
                email: normalizedEmail,
                password
            }
        });

        const authUser = authData.user;
        if (!authUser || !authData.access_token) {
            return res.status(401).json({
                success: false,
                message: "Invalid credentials."
            });
        }

        // Retrieve authoritative application user profile
        let users = await supabase.rest("users", {
            query: `select=*&auth_user_id=eq.${encodeURIComponent(authUser.id)}&limit=1`
        });

        if (!users || users.length === 0) {
            users = await supabase.rest("users", {
                query: `select=*&email=eq.${encodeURIComponent(normalizedEmail)}&limit=1`
            });
        }

        const appUser = users && users[0];
        if (!appUser) {
            return res.status(404).json({
                success: false,
                message: "User profile not found."
            });
        }

        if (appUser.account_status !== "Active") {
            return res.status(403).json({
                success: false,
                message: `Your account is ${appUser.account_status}. Please contact LAVISH administration.`
            });
        }

        if (role && appUser.role !== role) {
            return res.status(403).json({
                success: false,
                message: `Role mismatch. This account is registered as ${appUser.role}.`
            });
        }

        // Link auth_user_id if needed & update last_login
        await supabase.rest("users", {
            method: "PATCH",
            query: `user_id=eq.${encodeURIComponent(appUser.user_id)}`,
            body: {
                auth_user_id: authUser.id,
                last_login: new Date().toISOString()
            }
        });

        let roleProfile = null;
        if (appUser.role === "Customer") {
            const cust = await supabase.rest("customers", {
                query: `select=*&user_id=eq.${encodeURIComponent(appUser.user_id)}&limit=1`
            });
            roleProfile = cust && cust[0] ? cust[0] : null;
        } else if (appUser.role === "Employee") {
            const emp = await supabase.rest("employees", {
                query: `select=*&user_id=eq.${encodeURIComponent(appUser.user_id)}&limit=1`
            });
            roleProfile = emp && emp[0] ? emp[0] : null;
        }

        return res.status(200).json({
            success: true,
            access_token: authData.access_token,
            refresh_token: authData.refresh_token,
            expires_in: authData.expires_in,
            redirectTo: ROLE_DASHBOARD[appUser.role] || "/pages/user/user-dashboard.html",
            user: appUser,
            profile: roleProfile
        });
    } catch (err) {
        console.error("login error:", err);
        const status = err.statusCode === 400 ? 401 : (err.statusCode || 500);
        return res.status(status).json({
            success: false,
            message: err.message || "Authentication failed."
        });
    }
};

exports.oauthSync = async (req, res) => {
    try {
        const authHeader = req.headers.authorization || "";
        const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
        if (!token) {
            return res.status(401).json({ success: false, message: "Missing OAuth access token." });
        }

        const authUser = await supabase.verifyAuthToken(token);
        const email = (authUser.email || "").toLowerCase();
        if (!email) {
            return res.status(400).json({ success: false, message: "Authenticated OAuth account has no email." });
        }

        let users = await supabase.rest("users", {
            query: `select=*&auth_user_id=eq.${encodeURIComponent(authUser.id)}&limit=1`
        });

        if (!users || users.length === 0) {
            users = await supabase.rest("users", {
                query: `select=*&email=eq.${encodeURIComponent(email)}&limit=1`
            });
        }

        let appUser = users && users[0];

        if (!appUser) {
            // New OAuth user: ALWAYS provision as Customer only, never Employee/Administrator
            const fullName = (authUser.user_metadata && (authUser.user_metadata.full_name || authUser.user_metadata.name))
                || email.split("@")[0];
            const avatar = authUser.user_metadata && authUser.user_metadata.avatar_url ? authUser.user_metadata.avatar_url : null;

            const inserted = await supabase.rest("users", {
                method: "POST",
                body: {
                    auth_user_id: authUser.id,
                    full_name: fullName,
                    email,
                    role: "Customer",
                    profile_image: avatar,
                    account_status: "Active",
                    last_login: new Date().toISOString()
                }
            });
            appUser = inserted && inserted[0];

            if (appUser) {
                const custCode = `CUST-${appUser.user_id.replace(/-/g, "").slice(0, 6).toUpperCase()}`;
                await supabase.rest("customers", {
                    method: "POST",
                    body: {
                        user_id: appUser.user_id,
                        customer_code: custCode,
                        contact_person: fullName
                    }
                });
            }
        } else {
            if (appUser.account_status !== "Active") {
                return res.status(403).json({
                    success: false,
                    message: `Account is ${appUser.account_status}. Access denied.`
                });
            }
            await supabase.rest("users", {
                method: "PATCH",
                query: `user_id=eq.${encodeURIComponent(appUser.user_id)}`,
                body: {
                    auth_user_id: authUser.id,
                    last_login: new Date().toISOString()
                }
            });
        }

        return res.status(200).json({
            success: true,
            user: appUser,
            redirectTo: ROLE_DASHBOARD[appUser.role] || "/pages/user/user-dashboard.html"
        });
    } catch (err) {
        console.error("oauthSync error:", err);
        return res.status(err.statusCode || 500).json({
            success: false,
            message: err.message || "OAuth profile sync failed."
        });
    }
};

exports.forgotPassword = async (req, res) => {
    try {
        const { email } = req.body;
        if (!email) {
            return res.status(400).json({ success: false, message: "Email address is required." });
        }
        const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5000";
        await supabase.supabaseFetch("/auth/v1/recover", {
            method: "POST",
            useSecret: false,
            body: {
                email: String(email).trim().toLowerCase(),
                redirect_to: `${frontendUrl}/pages/forgot.html`
            }
        });
        return res.status(200).json({
            success: true,
            message: "Password recovery email sent. Check your inbox for the reset link."
        });
    } catch (err) {
        console.error("forgotPassword error:", err);
        return res.status(err.statusCode || 500).json({
            success: false,
            message: err.message || "Unable to initiate password reset."
        });
    }
};

exports.resetPassword = async (req, res) => {
    try {
        const authHeader = req.headers.authorization || "";
        const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
        const { password } = req.body;

        if (!token) {
            return res.status(401).json({ success: false, message: "Recovery session token is required." });
        }
        if (!password || String(password).length < 6) {
            return res.status(400).json({ success: false, message: "Password must be at least 6 characters." });
        }

        await supabase.supabaseFetch("/auth/v1/user", {
            method: "PUT",
            useSecret: false,
            accessToken: token,
            body: { password }
        });

        return res.status(200).json({
            success: true,
            message: "Password updated successfully. You may now sign in."
        });
    } catch (err) {
        console.error("resetPassword error:", err);
        return res.status(err.statusCode || 500).json({
            success: false,
            message: err.message || "Failed to update password."
        });
    }
};

exports.getMe = async (req, res) => {
    return res.status(200).json({
        success: true,
        user: req.user,
        customer: req.customer || null,
        employee: req.employee || null,
        redirectTo: ROLE_DASHBOARD[req.user.role] || "/pages/user/user-dashboard.html"
    });
};
