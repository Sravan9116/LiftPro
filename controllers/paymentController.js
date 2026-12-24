const crypto = require("crypto");
const supabase = require("../config/supabase");
const { sendTemplatedEmail } = require("../config/email");
const { getPublicSiteUrl } = require("../config/publicSite");
const { formatInr } = require("../utils/istTime");

exports.getPayments = async (req, res) => {
    try {
        let query = "select=*,invoices(invoice_number,invoice_type,total_amount,payment_status)&order=created_at.desc";
        if (req.user.role === "Customer") {
            if (!req.customer) {
                return res.status(404).json({ success: false, message: "Customer profile not found." });
            }
            query += `&customer_id=eq.${encodeURIComponent(req.customer.customer_id)}`;
        } else if (!["Super Administrator", "Administrator"].includes(req.user.role)) {
            return res.status(403).json({ success: false, message: "Access denied." });
        }

        const payments = await supabase.rest("payments", { query });
        return res.status(200).json({ success: true, payments: payments || [] });
    } catch (err) {
        console.error("getPayments error:", err);
        return res.status(err.statusCode || 500).json({
            success: false,
            message: err.message || "Unable to fetch payments."
        });
    }
};

exports.createOrder = async (req, res) => {
    try {
        const keyId = process.env.RAZORPAY_KEY_ID;
        const keySecret = process.env.RAZORPAY_KEY_SECRET;
        if (!keyId || !keySecret) {
            return res.status(503).json({
                success: false,
                message: "Payment gateway (Razorpay) keys are not configured on the server."
            });
        }

        const { invoice_id } = req.body;
        if (!invoice_id) {
            return res.status(400).json({ success: false, message: "invoice_id is required." });
        }

        const invoices = await supabase.rest("invoices", {
            query: `select=*&invoice_id=eq.${encodeURIComponent(invoice_id)}&limit=1`
        });
        const invoice = invoices && invoices[0];
        if (!invoice) {
            return res.status(404).json({ success: false, message: "Invoice not found." });
        }

        if (req.user.role === "Customer" && (!req.customer || invoice.customer_id !== req.customer.customer_id)) {
            return res.status(403).json({ success: false, message: "Access denied for this invoice." });
        }

        if (invoice.payment_status === "Paid") {
            return res.status(400).json({ success: false, message: "Invoice is already paid." });
        }

        const amountPaise = Math.round(Number(invoice.total_amount) * 100);
        const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");

        const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
            method: "POST",
            headers: {
                Authorization: `Basic ${basicAuth}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                amount: amountPaise,
                currency: "INR",
                receipt: invoice.invoice_number,
                notes: {
                    invoice_id: invoice.invoice_id,
                    customer_id: invoice.customer_id
                }
            })
        });

        const order = await rzpRes.json();
        if (!rzpRes.ok || !order.id) {
            return res.status(502).json({
                success: false,
                message: (order && order.error && order.error.description) || "Failed to create Razorpay order."
            });
        }

        const inserted = await supabase.rest("payments", {
            method: "POST",
            body: {
                invoice_id: invoice.invoice_id,
                customer_id: invoice.customer_id,
                amount: invoice.total_amount,
                currency: "INR",
                payment_method: "Razorpay",
                razorpay_order_id: order.id,
                transaction_reference: order.id,
                payment_status: "Pending"
            }
        });

        return res.status(201).json({
            success: true,
            keyId,
            order,
            payment: inserted && inserted[0]
        });
    } catch (err) {
        console.error("createOrder error:", err);
        return res.status(err.statusCode || 500).json({
            success: false,
            message: err.message || "Payment initiation failed."
        });
    }
};

exports.verifyPayment = async (req, res) => {
    try {
        const keySecret = process.env.RAZORPAY_KEY_SECRET;
        if (!keySecret) {
            return res.status(503).json({ success: false, message: "Razorpay secret not configured." });
        }

        const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
        if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
            return res.status(400).json({ success: false, message: "Missing payment verification parameters." });
        }

        // Strict server-side HMAC-SHA256 verification
        const expectedSignature = crypto
            .createHmac("sha256", keySecret)
            .update(`${razorpay_order_id}|${razorpay_payment_id}`)
            .digest("hex");

        const sigBuf = Buffer.from(String(razorpay_signature), "utf8");
        const expBuf = Buffer.from(expectedSignature, "utf8");
        const isValid = sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);

        if (!isValid) {
            await supabase.rest("payments", {
                method: "PATCH",
                query: `razorpay_order_id=eq.${encodeURIComponent(razorpay_order_id)}`,
                body: { payment_status: "Failed" }
            }).catch(() => {});

            return res.status(400).json({
                success: false,
                message: "Payment signature verification failed."
            });
        }

        // Idempotent duplicate verification guard
        const existingVerified = await supabase.rest("payments", {
            query: `select=*&razorpay_payment_id=eq.${encodeURIComponent(razorpay_payment_id)}&payment_status=eq.Verified&limit=1`
        });
        if (existingVerified && existingVerified[0]) {
            return res.status(200).json({
                success: true,
                alreadyVerified: true,
                message: "Payment already verified and recorded.",
                payment: existingVerified[0]
            });
        }

        const updated = await supabase.rest("payments", {
            method: "PATCH",
            query: `razorpay_order_id=eq.${encodeURIComponent(razorpay_order_id)}`,
            body: {
                razorpay_payment_id,
                transaction_reference: razorpay_payment_id,
                payment_status: "Verified",
                verified_at: new Date().toISOString()
            }
        });

        const payment = updated && updated[0];
        if (payment) {
            await supabase.rest("invoices", {
                method: "PATCH",
                query: `invoice_id=eq.${encodeURIComponent(payment.invoice_id)}`,
                body: { payment_status: "Paid", paid_amount: payment.amount }
            });

            const siteUrl = getPublicSiteUrl(req, { required: false }) || "";
            await sendTemplatedEmail({
                to: req.user.email,
                subject: `LAVISH Payment Confirmation — ${razorpay_payment_id}`,
                template: "payment-confirmation",
                vars: {
                    SITE_URL: siteUrl,
                    FULL_NAME: req.user.full_name || "Customer",
                    AMOUNT: formatInr(payment.amount),
                    TXN_REF: razorpay_payment_id,
                    PORTAL_URL: siteUrl ? `${siteUrl}/pages/user/user-dashboard.html#invoices` : "/pages/user/user-dashboard.html#invoices"
                }
            }).catch(() => {});
        }

        return res.status(200).json({
            success: true,
            message: "Payment verified and invoice marked as Paid.",
            payment
        });
    } catch (err) {
        console.error("verifyPayment error:", err);
        return res.status(err.statusCode || 500).json({
            success: false,
            message: err.message || "Payment verification error."
        });
    }
};

/**
 * Razorpay Server-to-Server Webhook Verification (requires RAZORPAY_WEBHOOK_SECRET)
 */
exports.handleWebhook = async (req, res) => {
    try {
        const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
        if (!webhookSecret) {
            return res.status(503).json({ success: false, message: "Webhook secret not configured." });
        }
        const signature = req.headers["x-razorpay-signature"];
        const rawPayload = JSON.stringify(req.body || {});
        const expected = crypto.createHmac("sha256", webhookSecret).update(rawPayload).digest("hex");
        const sigBuf = Buffer.from(String(signature || ""), "utf8");
        const expBuf = Buffer.from(expected, "utf8");
        if (!signature || sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
            return res.status(400).json({ success: false, message: "Invalid webhook signature." });
        }

        const event = req.body && req.body.event;
        const payEntity = req.body && req.body.payload && req.body.payload.payment && req.body.payload.payment.entity;
        if (event === "payment.captured" && payEntity && payEntity.order_id) {
            const updated = await supabase.rest("payments", {
                method: "PATCH",
                query: `razorpay_order_id=eq.${encodeURIComponent(payEntity.order_id)}&payment_status=neq.Verified`,
                body: {
                    razorpay_payment_id: payEntity.id,
                    transaction_reference: payEntity.id,
                    payment_status: "Verified",
                    verified_at: new Date().toISOString()
                }
            });
            if (updated && updated[0]) {
                await supabase.rest("invoices", {
                    method: "PATCH",
                    query: `invoice_id=eq.${encodeURIComponent(updated[0].invoice_id)}`,
                    body: { payment_status: "Paid", paid_amount: updated[0].amount }
                });
            }
        }
        return res.status(200).json({ success: true, received: true });
    } catch (err) {
        return res.status(500).json({ success: false, message: err.message });
    }
};
