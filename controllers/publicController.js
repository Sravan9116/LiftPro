const supabase = require("../config/supabase");
const { sendEmail } = require("../config/email");
const { getPublicSiteUrl, isProductionRuntime } = require("../config/publicSite");

exports.getPublicConfig = (req, res) => {
    res.status(200).json({
        success: true,
        supabaseConfigured: supabase.isAuthConfigured(),
        supabaseServerConfigured: supabase.isConfigured(),
        supabaseUrl: supabase.SUPABASE_URL || "",
        supabasePublishableKey: supabase.SUPABASE_PUBLISHABLE_KEY || "",
        razorpayKeyId: process.env.RAZORPAY_KEY_ID || "",
        siteUrl: getPublicSiteUrl(req, { required: false }) || "",
        environment: isProductionRuntime() ? "production" : "development"
    });
};

exports.getLiftModels = async (req, res) => {
    try {
        if (!supabase.isConfigured()) {
            return res.status(503).json({
                success: false,
                code: "SUPABASE_NOT_CONFIGURED",
                message: "Supabase URL is not configured in environment variables."
            });
        }
        const models = await supabase.rest("lift_models", {
            query: "select=*&availability_status=neq.Discontinued&order=sort_order.asc,created_at.asc"
        });
        return res.status(200).json({ success: true, models: models || [] });
    } catch (err) {
        console.error("getLiftModels error:", err);
        return res.status(err.statusCode || 500).json({
            success: false,
            message: err.message || "Failed to load lift models."
        });
    }
};

exports.submitContactMessage = async (req, res) => {
    try {
        const { name, email, phone, subject, message } = req.body;
        if (!name || !email || !subject || !message) {
            return res.status(400).json({
                success: false,
                message: "Name, email, subject, and message are required."
            });
        }

        const inserted = await supabase.rest("contact_messages", {
            method: "POST",
            body: {
                name: String(name).trim(),
                email: String(email).trim(),
                phone: phone ? String(phone).trim() : null,
                subject: String(subject).trim(),
                message: String(message).trim(),
                status: "New"
            }
        });

        // Notify active administrators
        const admins = await supabase.rest("users", {
            query: "select=user_id,email&role=eq.Administrator&account_status=eq.Active"
        });
        for (const admin of admins || []) {
            await supabase.rest("notifications", {
                method: "POST",
                body: {
                    user_id: admin.user_id,
                    title: "New Contact Message",
                    message: `${name} (${email}) sent: ${subject}`,
                    notification_type: "contact_message"
                }
            }).catch(() => {});
        }

        await sendEmail({
            to: process.env.EMAIL,
            subject: `[LAVISH Contact] ${subject}`,
            html: `<p><strong>From:</strong> ${name} (${email}, ${phone || "N/A"})</p><p>${message}</p>`
        }).catch(() => {});

        return res.status(201).json({
            success: true,
            message: "Thank you for contacting LAVISH. Our engineering desk will respond shortly.",
            record: inserted && inserted[0]
        });
    } catch (err) {
        console.error("submitContactMessage error:", err);
        return res.status(err.statusCode || 500).json({
            success: false,
            message: err.message || "Unable to submit message."
        });
    }
};

exports.submitPublicServiceRequest = async (req, res) => {
    try {
        const { service_type, requester_name, requester_email, requester_phone, service_notes, scheduled_date, customer_id, lift_id } = req.body;
        if (!service_type || !requester_name || !requester_email) {
            return res.status(400).json({
                success: false,
                message: "Service type, name, and email are required."
            });
        }

        const inserted = await supabase.rest("services", {
            method: "POST",
            body: {
                service_type: String(service_type).trim(),
                requester_name: String(requester_name).trim(),
                requester_email: String(requester_email).trim(),
                requester_phone: requester_phone ? String(requester_phone).trim() : null,
                service_notes: service_notes ? String(service_notes).trim() : null,
                scheduled_date: scheduled_date || null,
                customer_id: customer_id || null,
                lift_id: lift_id || null,
                service_status: "Requested"
            }
        });

        return res.status(201).json({
            success: true,
            message: "Service request submitted successfully.",
            service: inserted && inserted[0]
        });
    } catch (err) {
        console.error("submitPublicServiceRequest error:", err);
        return res.status(err.statusCode || 500).json({
            success: false,
            message: err.message || "Unable to submit service request."
        });
    }
};

exports.submitPublicQuotation = async (req, res) => {
    try {
        const {
            model_id,
            requester_name,
            requester_email,
            requester_phone,
            requirements,
            configuration
        } = req.body;

        if (!requester_name || !requester_email) {
            return res.status(400).json({
                success: false,
                message: "Name and email are required to request a quotation."
            });
        }

        const inserted = await supabase.rest("quotation_requests", {
            method: "POST",
            body: {
                model_id: model_id || null,
                requester_name: String(requester_name).trim(),
                requester_email: String(requester_email).trim(),
                requester_phone: requester_phone ? String(requester_phone).trim() : null,
                requirements: {
                    ...(requirements || {}),
                    configuration: configuration || null
                },
                quotation_status: "Pending"
            }
        });

        return res.status(201).json({
            success: true,
            message: "Quotation request submitted. Our solutions team will review and respond.",
            quotation: inserted && inserted[0]
        });
    } catch (err) {
        console.error("submitPublicQuotation error:", err);
        return res.status(err.statusCode || 500).json({
            success: false,
            message: err.message || "Unable to submit quotation request."
        });
    }
};
