const supabase = require("../config/supabase");
const { sendEmail } = require("../config/email");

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

        // Check existing application user
        const existing = await supabase.rest("users", {
            query: `select=user_id,email&email=eq.${encodeURIComponent(normalizedEmail)}&limit=1`
        });

        if (existing && existing.length > 0) {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists."
            });
        }

        // Create account in Supabase Auth (always Customer role, never trust client role)
        const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5000";
        const signupRes = await supabase.supabaseFetch("/auth/v1/signup", {
            method: "POST",
            useSecret: false,
            body: {
                email: normalizedEmail,
                password,
                data: {
                    full_name: String(full_name).trim(),
                    phone: String(phone).trim()
                },
                redirect_to: `${frontendUrl}/pages/login.html`
            }
        });

        const authUser = signupRes.user || signupRes;
        const authUserId = authUser && authUser.id;

        if (authUserId) {
            // Ensure profile exists even if DB trigger hasn't been executed yet
            const checkUser = await supabase.rest("users", {
                query: `select=user_id&auth_user_id=eq.${encodeURIComponent(authUserId)}&limit=1`
            });

            if (!checkUser || checkUser.length === 0) {
                const insertedUsers = await supabase.rest("users", {
                    method: "POST",
                    body: {
                        auth_user_id: authUserId,
                        full_name: String(full_name).trim(),
                        email: normalizedEmail,
                        phone: String(phone).trim(),
                        role: "Customer",
                        account_status: "Active"
                    }
                });
                const newUser = insertedUsers && insertedUsers[0];
                if (newUser) {
                    const custCode = `CUST-${newUser.user_id.replace(/-/g, "").slice(0, 6).toUpperCase()}`;
                    await supabase.rest("customers", {
                        method: "POST",
                        body: {
                            user_id: newUser.user_id,
                            customer_code: custCode,
                            contact_person: String(full_name).trim()
                        }
                    });
                }
            }
        }

        // Optional welcome email via Nodemailer if SMTP is configured
        await sendEmail({
            to: normalizedEmail,
            subject: "Welcome to LAVISH — Customized Elevator Solutions",
            html: `<h2>Welcome to LAVISH, ${String(full_name).trim()}</h2><p>Your Customer Portal registration has been received. Please verify your email address if prompted by Supabase Auth to sign in.</p>`
        }).catch(() => {});

        return res.status(201).json({
            success: true,
            requiresEmailVerification: !signupRes.access_token,
            message: signupRes.access_token
                ? "Customer registered successfully."
                : "Registration successful! Please check your email to verify your account before logging in."
        });
    } catch (err) {
        console.error("registerCustomer error:", err);
        return res.status(err.statusCode || 500).json({
            success: false,
            message: err.message || "Registration failed."
        });
    }
};
