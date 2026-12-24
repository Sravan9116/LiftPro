const supabase = require("../config/supabase");
const { sendTemplatedEmail } = require("../config/email");
const { buildRedirectUrl, getPublicSiteUrl } = require("../config/publicSite");

const ROLE_DASHBOARD = {
    Administrator: "/pages/admin/admin-dashboard.html",
    Employee: "/pages/employee/employee-dashboard.html",
    Customer: "/pages/user/user-dashboard.html"
};

async function syncUserAndRoleProfile(authUser, fallbackEmail) {
    const normalizedEmail = String((authUser && authUser.email) || fallbackEmail || "").trim().toLowerCase();

    let users = await supabase.rest("users", {
        query: `select=*&auth_user_id=eq.${encodeURIComponent(authUser.id)}&limit=1`
    });

    if ((!users || users.length === 0) && normalizedEmail) {
        users = await supabase.rest("users", {
            query: `select=*&email=eq.${encodeURIComponent(normalizedEmail)}&limit=1`
        });
    }

    let appUser = users && users[0];
    let isFirstActivation = false;

    if (!appUser && normalizedEmail) {
        isFirstActivation = true;
        const fullName = (authUser.user_metadata && (authUser.user_metadata.full_name || authUser.user_metadata.name))
            || normalizedEmail.split("@")[0];
        const phone = (authUser.user_metadata && authUser.user_metadata.phone) || null;
        const avatar = (authUser.user_metadata && authUser.user_metadata.avatar_url) || null;

        const inserted = await supabase.rest("users", {
            method: "POST",
            body: {
                auth_user_id: authUser.id,
                full_name: fullName,
                email: normalizedEmail,
                phone,
                role: "Customer",
                profile_image: avatar,
                account_status: "Active",
                last_login: new Date().toISOString()
            }
        });
        appUser = inserted && inserted[0];
    } else if (appUser) {
        if (!appUser.last_login) isFirstActivation = true;
        await supabase.rest("users", {
            method: "PATCH",
            query: `user_id=eq.${encodeURIComponent(appUser.user_id)}`,
            body: {
                auth_user_id: authUser.id,
                last_login: new Date().toISOString()
            }
        });
    }

    let roleProfile = null;
    if (appUser && appUser.role === "Customer") {
        let cust = await supabase.rest("customers", {
            query: `select=*&user_id=eq.${encodeURIComponent(appUser.user_id)}&limit=1`
        });
        if (!cust || cust.length === 0) {
            const custCode = `CUST-${appUser.user_id.replace(/-/g, "").slice(0, 6).toUpperCase()}`;
            cust = await supabase.rest("customers", {
                method: "POST",
                body: {
                    user_id: appUser.user_id,
                    customer_code: custCode,
                    contact_person: appUser.full_name || "Customer"
                }
            });
        }
        roleProfile = cust && cust[0] ? cust[0] : null;
    } else if (appUser && appUser.role === "Employee") {
        const emp = await supabase.rest("employees", {
            query: `select=*&user_id=eq.${encodeURIComponent(appUser.user_id)}&limit=1`
        });
        roleProfile = emp && emp[0] ? emp[0] : null;
    }

    return { appUser, roleProfile, isFirstActivation };
}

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

        const { appUser, roleProfile } = await syncUserAndRoleProfile(authUser, normalizedEmail);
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
        console.error("login error:", err.message);
        const msg = String(err.message || "");
        if (err.errorCode === "email_not_confirmed" || /email not confirmed/i.test(msg)) {
            return res.status(403).json({
                success: false,
                code: "EMAIL_NOT_CONFIRMED",
                requiresEmailVerification: true,
                email: String((req.body && req.body.email) || "").trim().toLowerCase(),
                message: "Your email address is not verified yet. Enter your OTP verification code or resend a fresh confirmation email."
            });
        }
        const status = err.statusCode === 400 ? 401 : (err.statusCode || 500);
        return res.status(status).json({
            success: false,
            message: err.message || "Authentication failed."
        });
    }
};

exports.verifyOtp = async (req, res) => {
    try {
        const { email, token, token_hash, type = "signup" } = req.body;
        const allowedTypes = new Set(["signup", "email", "recovery", "email_change", "invite"]);
        const cleanType = allowedTypes.has(type) ? type : "signup";

        let payload;
        if (token_hash) {
            payload = { token_hash: String(token_hash).trim(), type: cleanType };
        } else {
            if (!email || !token) {
                return res.status(400).json({
                    success: false,
                    message: "Email address and verification OTP code are required."
                });
            }
            payload = {
                email: String(email).trim().toLowerCase(),
                token: String(token).trim(),
                type: cleanType
            };
        }

        let authData;
        try {
            authData = await supabase.supabaseFetch("/auth/v1/verify", {
                method: "POST",
                useSecret: false,
                body: payload
            });
        } catch (primaryErr) {
            // If user verifies with OTP under signup vs email magiclink type, retry safely with "email" when email+token was used
            if (!token_hash && cleanType === "signup" && (primaryErr.statusCode === 400 || primaryErr.statusCode === 403)) {
                authData = await supabase.supabaseFetch("/auth/v1/verify", {
                    method: "POST",
                    useSecret: false,
                    body: { ...payload, type: "email" }
                });
            } else {
                throw primaryErr;
            }
        }

        const authUser = authData && authData.user;
        if (!authUser || !authData.access_token) {
            return res.status(400).json({
                success: false,
                message: "Verification code was invalid or expired."
            });
        }

        const { appUser, roleProfile, isFirstActivation } = await syncUserAndRoleProfile(authUser, email);
        if (!appUser) {
            return res.status(404).json({
                success: false,
                message: "Verified user profile could not be synchronized."
            });
        }

        if (appUser.account_status !== "Active") {
            return res.status(403).json({
                success: false,
                message: `Your account is ${appUser.account_status}. Please contact LAVISH administration.`
            });
        }

        // Send post-verification welcome email once on first activation (non-recovery)
        if (cleanType !== "recovery" && isFirstActivation && appUser.role === "Customer") {
            const siteUrl = getPublicSiteUrl(req, { required: false }) || "";
            await sendTemplatedEmail({
                to: appUser.email,
                subject: "Welcome to LAVISH Elevator Systems — Account Verified",
                template: "welcome",
                vars: {
                    SITE_URL: siteUrl,
                    FULL_NAME: appUser.full_name || "Customer",
                    CUSTOMER_CODE: (roleProfile && roleProfile.customer_code) || "CUSTOMER",
                    PORTAL_URL: siteUrl ? `${siteUrl}${ROLE_DASHBOARD.Customer}` : ROLE_DASHBOARD.Customer
                }
            }).catch(() => {});
        }

        return res.status(200).json({
            success: true,
            type: cleanType,
            access_token: authData.access_token,
            refresh_token: authData.refresh_token,
            expires_in: authData.expires_in,
            user: appUser,
            profile: roleProfile,
            redirectTo: cleanType === "recovery"
                ? "/pages/forgot.html"
                : (ROLE_DASHBOARD[appUser.role] || ROLE_DASHBOARD.Customer),
            message: "Email verified successfully!"
        });
    } catch (err) {
        console.error("verifyOtp error:", err.message);
        const status = err.statusCode === 400 || err.statusCode === 401 || err.statusCode === 403 ? 400 : (err.statusCode || 500);
        return res.status(status).json({
            success: false,
            code: "OTP_VERIFICATION_FAILED",
            message: /expired|invalid/i.test(err.message || "")
                ? "Verification code is invalid or expired. Please request a fresh code."
                : (err.message || "Could not verify email.")
        });
    }
};

exports.resendVerification = async (req, res) => {
    try {
        const { email, type = "signup" } = req.body;
        if (!email) {
            return res.status(400).json({
                success: false,
                message: "Email address is required to resend verification."
            });
        }

        const normalizedEmail = String(email).trim().toLowerCase();
        const redirectTarget = type === "recovery"
            ? buildRedirectUrl("/pages/forgot.html", req)
            : buildRedirectUrl("/pages/verify.html", req);

        if (type === "recovery") {
            await supabase.supabaseFetch(
                `/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTarget)}`,
                {
                    method: "POST",
                    useSecret: false,
                    body: { email: normalizedEmail }
                }
            );
        } else {
            await supabase.supabaseFetch(
                `/auth/v1/resend?redirect_to=${encodeURIComponent(redirectTarget)}`,
                {
                    method: "POST",
                    useSecret: false,
                    body: {
                        type: "signup",
                        email: normalizedEmail,
                        options: { emailRedirectTo: redirectTarget }
                    }
                }
            );
        }

        return res.status(200).json({
            success: true,
            email: normalizedEmail,
            message: "A fresh verification link and 6-digit OTP code have been sent to your email."
        });
    } catch (err) {
        console.error("resendVerification error:", err.message);
        if (err.statusCode === 429) {
            return res.status(429).json({
                success: false,
                code: "RATE_LIMITED",
                message: "Please wait 60 seconds before requesting another verification email."
            });
        }
        return res.status(err.statusCode || 500).json({
            success: false,
            message: err.message || "Unable to resend verification email."
        });
    }
};

exports.oauthSync = async (req, res) => {
    try {
        const authHeader = req.headers.authorization || "";
        const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
        if (!token) {
            return res.status(401).json({ success: false, message: "Missing access token." });
        }

        const authUser = await supabase.verifyAuthToken(token);
        const email = (authUser.email || "").toLowerCase();
        if (!email) {
            return res.status(400).json({ success: false, message: "Authenticated account has no email." });
        }

        const { appUser, roleProfile, isFirstActivation } = await syncUserAndRoleProfile(authUser, email);
        if (!appUser) {
            return res.status(404).json({ success: false, message: "Unable to create user profile." });
        }
        if (appUser.account_status !== "Active") {
            return res.status(403).json({
                success: false,
                message: `Account is ${appUser.account_status}. Access denied.`
            });
        }

        if (isFirstActivation && appUser.role === "Customer") {
            const siteUrl = getPublicSiteUrl(req, { required: false }) || "";
            await sendTemplatedEmail({
                to: appUser.email,
                subject: "Welcome to LAVISH Elevator Systems — Account Verified",
                template: "welcome",
                vars: {
                    SITE_URL: siteUrl,
                    FULL_NAME: appUser.full_name || "Customer",
                    CUSTOMER_CODE: (roleProfile && roleProfile.customer_code) || "CUSTOMER",
                    PORTAL_URL: siteUrl ? `${siteUrl}${ROLE_DASHBOARD.Customer}` : ROLE_DASHBOARD.Customer
                }
            }).catch(() => {});
        }

        return res.status(200).json({
            success: true,
            user: appUser,
            profile: roleProfile,
            redirectTo: ROLE_DASHBOARD[appUser.role] || ROLE_DASHBOARD.Customer
        });
    } catch (err) {
        console.error("oauthSync error:", err.message);
        return res.status(err.statusCode || 500).json({
            success: false,
            message: err.message || "Profile synchronization failed."
        });
    }
};

exports.forgotPassword = async (req, res) => {
    try {
        const { email } = req.body;
        if (!email) {
            return res.status(400).json({ success: false, message: "Email address is required." });
        }

        const normalizedEmail = String(email).trim().toLowerCase();
        const recoveryRedirectUrl = buildRedirectUrl("/pages/forgot.html", req);

        await supabase.supabaseFetch(
            `/auth/v1/recover?redirect_to=${encodeURIComponent(recoveryRedirectUrl)}`,
            {
                method: "POST",
                useSecret: false,
                body: { email: normalizedEmail }
            }
        );

        return res.status(200).json({
            success: true,
            message: "Password recovery email sent. Check your inbox for the reset link or one-time recovery code."
        });
    } catch (err) {
        console.error("forgotPassword error:", err.message);
        if (err.statusCode === 429) {
            return res.status(429).json({
                success: false,
                code: "RATE_LIMITED",
                message: "Please wait 60 seconds before requesting another password reset email."
            });
        }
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

        const authUser = await supabase.verifyAuthToken(token);
        await supabase.supabaseFetch("/auth/v1/user", {
            method: "PUT",
            useSecret: false,
            accessToken: token,
            body: { password }
        });

        if (authUser && authUser.email) {
            const siteUrl = getPublicSiteUrl(req, { required: false }) || "";
            await sendTemplatedEmail({
                to: authUser.email,
                subject: "LAVISH Security Notice — Your Password Was Updated",
                template: "password-changed",
                vars: {
                    SITE_URL: siteUrl,
                    FULL_NAME: (authUser.user_metadata && authUser.user_metadata.full_name) || "LAVISH User",
                    EMAIL: authUser.email,
                    CHANGED_AT: new Date().toUTCString(),
                    SUPPORT_URL: siteUrl ? `${siteUrl}/pages/contact.html` : "/pages/contact.html"
                }
            }).catch(() => {});
        }

        return res.status(200).json({
            success: true,
            message: "Password updated successfully. You may now sign in with your new password."
        });
    } catch (err) {
        console.error("resetPassword error:", err.message);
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
        redirectTo: ROLE_DASHBOARD[req.user.role] || ROLE_DASHBOARD.Customer
    });
};
