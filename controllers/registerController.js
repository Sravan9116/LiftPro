const supabase = require("../config/supabase");
const { buildRedirectUrl } = require("../config/publicSite");

async function ensureCustomerProfile({ authUserId, full_name, email, phone }) {
    let checkUser = await supabase.rest("users", {
        query: `select=*&auth_user_id=eq.${encodeURIComponent(authUserId)}&limit=1`
    });
    if (!checkUser || checkUser.length === 0) {
        checkUser = await supabase.rest("users", {
            query: `select=*&email=eq.${encodeURIComponent(email)}&limit=1`
        });
    }

    let appUser = checkUser && checkUser[0];
    if (!appUser) {
        const insertedUsers = await supabase.rest("users", {
            method: "POST",
            body: {
                auth_user_id: authUserId,
                full_name: String(full_name).trim(),
                email,
                phone: String(phone).trim(),
                role: "Customer",
                account_status: "Active"
            }
        });
        appUser = insertedUsers && insertedUsers[0];
    } else if (!appUser.auth_user_id && authUserId) {
        const patched = await supabase.rest("users", {
            method: "PATCH",
            query: `user_id=eq.${encodeURIComponent(appUser.user_id)}`,
            body: { auth_user_id: authUserId }
        });
        appUser = (patched && patched[0]) || appUser;
    }

    if (appUser) {
        const existingCust = await supabase.rest("customers", {
            query: `select=customer_id&user_id=eq.${encodeURIComponent(appUser.user_id)}&limit=1`
        });
        if (!existingCust || existingCust.length === 0) {
            const custCode = `CUST-${appUser.user_id.replace(/-/g, "").slice(0, 6).toUpperCase()}`;
            await supabase.rest("customers", {
                method: "POST",
                body: {
                    user_id: appUser.user_id,
                    customer_code: custCode,
                    contact_person: String(full_name || appUser.full_name || "Customer").trim()
                }
            });
        }
    }
    return appUser;
}

exports.registerCustomer = async (req, res) => {
    try {
        const { full_name, email, phone, password } = req.body;

        if (!full_name || !email || !phone || !password) {
            return res.status(400).json({
                success: false,
                message: "Full name, email, phone number, and password are required."
            });
        }

        if (String(password).length < 6) {
            return res.status(400).json({
                success: false,
                message: "Password must be at least 6 characters long."
            });
        }

        const normalizedEmail = String(email).trim().toLowerCase();
        const verifyRedirectUrl = buildRedirectUrl("/pages/verify.html", req);

        // Check existing application user safely without deleting unverified accounts or duplicating profiles
        const existing = await supabase.rest("users", {
            query: `select=user_id,auth_user_id,email,full_name&email=eq.${encodeURIComponent(normalizedEmail)}&limit=1`
        });

        if (existing && existing.length > 0) {
            const existingRow = existing[0];
            let isConfirmed = true;

            if (existingRow.auth_user_id) {
                try {
                    const authRecord = await supabase.supabaseFetch(
                        `/auth/v1/admin/users/${encodeURIComponent(existingRow.auth_user_id)}`,
                        { method: "GET", useSecret: true }
                    );
                    isConfirmed = Boolean(authRecord && (authRecord.email_confirmed_at || authRecord.confirmed_at));
                } catch {
                    isConfirmed = true;
                }
            }

            if (!isConfirmed) {
                // Account exists but email is still unverified: resend Supabase verification email/OTP cleanly
                try {
                    await supabase.supabaseFetch(
                        `/auth/v1/resend?redirect_to=${encodeURIComponent(verifyRedirectUrl)}`,
                        {
                            method: "POST",
                            useSecret: false,
                            body: {
                                type: "signup",
                                email: normalizedEmail,
                                options: { emailRedirectTo: verifyRedirectUrl }
                            }
                        }
                    );
                } catch (resendErr) {
                    if (resendErr.statusCode === 429) {
                        return res.status(200).json({
                            success: true,
                            requiresEmailVerification: true,
                            unverifiedExisting: true,
                            code: "EMAIL_VERIFICATION_PENDING",
                            email: normalizedEmail,
                            message: "This account is awaiting email verification. Please enter your OTP code or wait briefly before requesting another link."
                        });
                    }
                    throw resendErr;
                }

                return res.status(200).json({
                    success: true,
                    requiresEmailVerification: true,
                    unverifiedExisting: true,
                    code: "EMAIL_VERIFICATION_PENDING",
                    email: normalizedEmail,
                    message: "This account is pending verification. A fresh verification link and OTP code have been sent to your email."
                });
            }

            return res.status(409).json({
                success: false,
                code: "ACCOUNT_EXISTS",
                message: "An account with this email already exists. Please sign in or reset your password."
            });
        }

        // Create new Customer account via Supabase Auth (Supabase delivers the branded confirm.html email + OTP)
        const signupRes = await supabase.supabaseFetch(
            `/auth/v1/signup?redirect_to=${encodeURIComponent(verifyRedirectUrl)}`,
            {
                method: "POST",
                useSecret: false,
                body: {
                    email: normalizedEmail,
                    password,
                    data: {
                        full_name: String(full_name).trim(),
                        phone: String(phone).trim()
                    },
                    options: {
                        emailRedirectTo: verifyRedirectUrl
                    }
                }
            }
        );

        const authUser = signupRes.user || signupRes;
        const authUserId = authUser && authUser.id;

        if (authUserId) {
            await ensureCustomerProfile({
                authUserId,
                full_name: String(full_name).trim(),
                email: normalizedEmail,
                phone: String(phone).trim()
            });
        }

        const needsVerification = !signupRes.access_token;

        return res.status(201).json({
            success: true,
            requiresEmailVerification: needsVerification,
            email: normalizedEmail,
            message: needsVerification
                ? "Registration successful! Enter the 6-digit OTP sent to your email or click the verification button in your inbox."
                : "Customer registered successfully."
        });
    } catch (err) {
        console.error("registerCustomer error:", err);
        return res.status(err.statusCode || 500).json({
            success: false,
            message: err.message || "Registration failed."
        });
    }
};
