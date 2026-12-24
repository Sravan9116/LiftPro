const supabase = require("../config/supabase");

const CUST_UPLOAD_BUCKETS = new Set(["profile-images", "customer-documents", "complaint-images", "quotation-documents"]);

exports.getDashboard = async (req, res) => {
    try {
        if (!req.customer) {
            return res.status(404).json({ success: false, message: "Customer profile not found." });
        }
        const custId = req.customer.customer_id;

        const [lifts, complaints, services, customizations, quotations, invoices, payments, documents, notifications, installations, instProgress, amcContracts, announcements, feedback] = await Promise.all([
            supabase.rest("lifts", { query: `select=*,employees(employee_code,users(full_name,phone))&customer_id=eq.${encodeURIComponent(custId)}&order=created_at.desc` }),
            supabase.rest("complaints", { query: `select=*,lifts(lift_name,lift_model),employees(employee_code,users(full_name,phone))&customer_id=eq.${encodeURIComponent(custId)}&order=created_at.desc` }),
            supabase.rest("services", { query: `select=*,lifts(lift_name),employees(employee_code,users(full_name,phone))&customer_id=eq.${encodeURIComponent(custId)}&order=created_at.desc` }),
            supabase.rest("lift_customizations", { query: `select=*,lift_models(model_name,category)&customer_id=eq.${encodeURIComponent(custId)}&order=created_at.desc` }),
            supabase.rest("quotation_requests", { query: `select=*,lift_models(model_name,category)&customer_id=eq.${encodeURIComponent(custId)}&order=created_at.desc` }),
            supabase.rest("invoices", { query: `select=*,lifts(lift_name)&customer_id=eq.${encodeURIComponent(custId)}&order=created_at.desc` }),
            supabase.rest("payments", { query: `select=*,invoices(invoice_number)&customer_id=eq.${encodeURIComponent(custId)}&order=created_at.desc` }),
            supabase.rest("documents", { query: `select=*&user_id=eq.${encodeURIComponent(req.user.user_id)}&order=uploaded_at.desc` }),
            supabase.rest("notifications", { query: `select=*&user_id=eq.${encodeURIComponent(req.user.user_id)}&order=created_at.desc&limit=25` }),
            supabase.rest("installations", { query: `select=*,lifts(lift_code,lift_name,lift_model,safety_certified,inspection_certificate_url),employees(employee_code,designation,users(full_name,phone))&customer_id=eq.${encodeURIComponent(custId)}&order=updated_at.desc` }).catch(() => []),
            supabase.rest("installation_progress", { query: "select=*,users(full_name)&order=created_at.desc&limit=200" }).catch(() => []),
            supabase.rest("amc_contracts", { query: `select=*,lifts(lift_name),employees(employee_code,users(full_name))&customer_id=eq.${encodeURIComponent(custId)}&order=expiry_date.asc` }).catch(() => []),
            supabase.rest("announcements", { query: "select=*&is_active=eq.true&target_audience=in.(All,Customers)&order=created_at.desc&limit=10" }).catch(() => []),
            supabase.rest("feedback", { query: `select=*&customer_id=eq.${encodeURIComponent(custId)}&order=created_at.desc` }).catch(() => [])
        ]);

        const instWithTimeline = (installations || []).map((inst) => ({
            ...inst,
            timeline: (instProgress || []).filter((p) => p.installation_id === inst.installation_id)
        }));

        return res.status(200).json({
            success: true,
            user: req.user,
            customer: req.customer,
            lifts: lifts || [],
            complaints: complaints || [],
            services: services || [],
            customizations: customizations || [],
            quotations: quotations || [],
            invoices: invoices || [],
            payments: payments || [],
            documents: documents || [],
            notifications: notifications || [],
            installations: instWithTimeline,
            amcContracts: amcContracts || [],
            announcements: announcements || [],
            feedback: feedback || []
        });
    } catch (err) {
        console.error("customerController.getDashboard error:", err);
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.updateProfile = async (req, res) => {
    try {
        const userPatch = {};
        if (req.body.full_name !== undefined) userPatch.full_name = req.body.full_name;
        if (req.body.phone !== undefined) userPatch.phone = req.body.phone;
        if (Object.keys(userPatch).length) {
            await supabase.rest("users", {
                method: "PATCH",
                query: `user_id=eq.${encodeURIComponent(req.user.user_id)}`,
                body: userPatch
            });
        }

        const custAllowed = ["company_name", "building_name", "contact_person", "gst_number", "address", "city", "state", "pincode", "installation_address", "customer_type"];
        const custPatch = {};
        for (const k of custAllowed) {
            if (req.body[k] !== undefined) custPatch[k] = req.body[k];
        }
        let updatedCust = req.customer;
        if (Object.keys(custPatch).length && req.customer) {
            const resCust = await supabase.rest("customers", {
                method: "PATCH",
                query: `customer_id=eq.${encodeURIComponent(req.customer.customer_id)}`,
                body: custPatch
            });
            updatedCust = resCust && resCust[0];
        }
        return res.status(200).json({ success: true, message: "Profile updated.", customer: updatedCust });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.saveCustomization = async (req, res) => {
    try {
        if (!req.customer) return res.status(404).json({ success: false, message: "Customer profile not found." });
        const { model_id, configuration } = req.body;
        if (!model_id || !configuration) {
            return res.status(400).json({ success: false, message: "model_id and configuration are required." });
        }

        // Compute estimate ONLY if administrator configured base_price on lift_models
        const models = await supabase.rest("lift_models", {
            query: `select=base_price,pricing_rules&model_id=eq.${encodeURIComponent(model_id)}&limit=1`
        });
        const model = models && models[0];
        let estimatedPrice = null;
        if (model && model.base_price !== null && model.base_price !== undefined) {
            estimatedPrice = Number(model.base_price);
        }

        const inserted = await supabase.rest("lift_customizations", {
            method: "POST",
            body: {
                customer_id: req.customer.customer_id,
                model_id,
                configuration,
                estimated_price: estimatedPrice
            }
        });
        return res.status(201).json({ success: true, customization: inserted && inserted[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.getCustomizationById = async (req, res) => {
    try {
        if (!req.customer) return res.status(404).json({ success: false, message: "Customer profile not found." });
        const rows = await supabase.rest("lift_customizations", {
            query: `select=*,lift_models(model_name,model_slug,category)&customization_id=eq.${encodeURIComponent(req.params.id)}&customer_id=eq.${encodeURIComponent(req.customer.customer_id)}&limit=1`
        });
        if (!rows || !rows[0]) return res.status(404).json({ success: false, message: "Saved configuration not found." });
        return res.status(200).json({ success: true, customization: rows[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.deleteCustomization = async (req, res) => {
    try {
        if (!req.customer) return res.status(404).json({ success: false, message: "Customer profile not found." });
        await supabase.rest("lift_customizations", {
            method: "DELETE",
            query: `customization_id=eq.${encodeURIComponent(req.params.id)}&customer_id=eq.${encodeURIComponent(req.customer.customer_id)}`
        });
        return res.status(200).json({ success: true, message: "Saved configuration deleted." });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.submitQuotation = async (req, res) => {
    try {
        if (!req.customer) return res.status(404).json({ success: false, message: "Customer profile not found." });
        const { model_id, customization_id, requirements } = req.body;

        const inserted = await supabase.rest("quotation_requests", {
            method: "POST",
            body: {
                customer_id: req.customer.customer_id,
                model_id: model_id || null,
                customization_id: customization_id || null,
                requester_name: req.user.full_name,
                requester_email: req.user.email,
                requester_phone: req.user.phone,
                requirements: requirements || {},
                quotation_status: "Pending"
            }
        });
        return res.status(201).json({ success: true, quotation: inserted && inserted[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.submitComplaint = async (req, res) => {
    try {
        if (!req.customer) return res.status(404).json({ success: false, message: "Customer profile not found." });
        const { lift_id, category, complaint_title, description, priority, emergency_advisory_ack } = req.body;
        if (!complaint_title || !description) {
            return res.status(400).json({ success: false, message: "Complaint title and description are required." });
        }

        const inserted = await supabase.rest("complaints", {
            method: "POST",
            body: {
                customer_id: req.customer.customer_id,
                lift_id: lift_id || null,
                category: category || "Other problems",
                complaint_title: String(complaint_title).trim(),
                description: String(description).trim(),
                priority: priority || "Medium",
                complaint_status: "Registered",
                emergency_advisory_ack: Boolean(emergency_advisory_ack)
            }
        });
        return res.status(201).json({ success: true, complaint: inserted && inserted[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.requestService = async (req, res) => {
    try {
        if (!req.customer) return res.status(404).json({ success: false, message: "Customer profile not found." });
        const { lift_id, service_type, scheduled_date, service_notes } = req.body;
        if (!service_type) {
            return res.status(400).json({ success: false, message: "service_type is required." });
        }

        const inserted = await supabase.rest("services", {
            method: "POST",
            body: {
                customer_id: req.customer.customer_id,
                lift_id: lift_id || null,
                service_type,
                scheduled_date: scheduled_date || null,
                service_notes: service_notes || null,
                requester_name: req.user.full_name,
                requester_email: req.user.email,
                requester_phone: req.user.phone,
                service_status: "Requested"
            }
        });
        return res.status(201).json({ success: true, service: inserted && inserted[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.getSupportMessages = async (req, res) => {
    try {
        if (!req.customer) return res.status(404).json({ success: false, message: "Customer profile not found." });
        const messages = await supabase.rest("support_messages", {
            query: `select=*,users(full_name,role)&customer_id=eq.${encodeURIComponent(req.customer.customer_id)}&order=created_at.asc`
        });
        return res.status(200).json({ success: true, messages: messages || [] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.postSupportMessage = async (req, res) => {
    try {
        if (!req.customer) return res.status(404).json({ success: false, message: "Customer profile not found." });
        if (!req.body.message) return res.status(400).json({ success: false, message: "Message cannot be empty." });

        const inserted = await supabase.rest("support_messages", {
            method: "POST",
            body: {
                customer_id: req.customer.customer_id,
                sender_id: req.user.user_id,
                sender_role: req.user.role,
                message: String(req.body.message).trim()
            }
        });
        return res.status(201).json({ success: true, message: inserted && inserted[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

const ALLOWED_DIRECT_MIMES = new Set([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "application/pdf"
]);
const MAX_DIRECT_BYTES = 10 * 1024 * 1024; // 10 MB direct browser-to-Supabase Storage

exports.signUpload = async (req, res) => {
    try {
        const { fileName, mimeType, sizeBytes, bucket: requestedBucket } = req.body;
        if (!fileName) {
            return res.status(400).json({ success: false, message: "File name is required." });
        }
        if (sizeBytes && Number(sizeBytes) > MAX_DIRECT_BYTES) {
            return res.status(413).json({ success: false, message: "File exceeds the 10 MB upload limit." });
        }
        if (mimeType && !ALLOWED_DIRECT_MIMES.has(String(mimeType).toLowerCase())) {
            return res.status(400).json({ success: false, message: "Unsupported file type. Allowed: JPG, PNG, WEBP, PDF." });
        }

        const bucket = CUST_UPLOAD_BUCKETS.has(requestedBucket) ? requestedBucket : "customer-documents";
        const ownerPrefix = String(req.user.auth_user_id || req.user.user_id);
        const safeName = `${Date.now()}-${String(fileName).replace(/[^a-zA-Z0-9._-]/g, "_")}`;
        const objectPath = `${ownerPrefix}/${safeName}`;

        const signed = await supabase.createSignedUploadUrl(bucket, objectPath);
        return res.status(200).json({
            success: true,
            ...signed
        });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.completeUpload = async (req, res) => {
    try {
        const { bucket: requestedBucket, path: objectPath, fileName, document_type, lift_id } = req.body;
        const ownerPrefix = String(req.user.auth_user_id || req.user.user_id);
        if (!objectPath || !String(objectPath).startsWith(`${ownerPrefix}/`)) {
            return res.status(403).json({ success: false, message: "Invalid storage path ownership." });
        }
        const bucket = CUST_UPLOAD_BUCKETS.has(requestedBucket) ? requestedBucket : "customer-documents";
        const signedUrl = await supabase.createSignedUrl(bucket, objectPath, 60 * 60 * 24 * 7);

        if (bucket === "profile-images") {
            await supabase.rest("users", {
                method: "PATCH",
                query: `user_id=eq.${encodeURIComponent(req.user.user_id)}`,
                body: { profile_image: signedUrl || objectPath }
            });
        }

        const doc = await supabase.rest("documents", {
            method: "POST",
            body: {
                user_id: req.user.user_id,
                lift_id: lift_id || null,
                document_name: fileName || objectPath.split("/").pop(),
                document_url: signedUrl || objectPath,
                storage_bucket: bucket,
                storage_path: objectPath,
                document_type: document_type || "Customer Document"
            }
        });
        return res.status(201).json({ success: true, url: signedUrl, document: doc && doc[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.uploadDocument = async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ success: false, message: "No file uploaded." });
        const bucket = CUST_UPLOAD_BUCKETS.has(req.body.bucket) ? req.body.bucket : "customer-documents";
        const safeName = `${Date.now()}-${req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
        const objectPath = `${req.user.auth_user_id || req.user.user_id}/${safeName}`;

        await supabase.uploadToStorage(bucket, objectPath, req.file.buffer, req.file.mimetype);
        const signedUrl = await supabase.createSignedUrl(bucket, objectPath, 60 * 60 * 24 * 7);

        if (bucket === "profile-images") {
            await supabase.rest("users", {
                method: "PATCH",
                query: `user_id=eq.${encodeURIComponent(req.user.user_id)}`,
                body: { profile_image: signedUrl || objectPath }
            });
        }

        const doc = await supabase.rest("documents", {
            method: "POST",
            body: {
                user_id: req.user.user_id,
                lift_id: req.body.lift_id || null,
                document_name: req.file.originalname,
                document_url: signedUrl || objectPath,
                storage_bucket: bucket,
                storage_path: objectPath,
                document_type: req.body.document_type || "Customer Document"
            }
        });
        return res.status(201).json({ success: true, url: signedUrl, document: doc && doc[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};
