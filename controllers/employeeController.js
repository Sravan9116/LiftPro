const supabase = require("../config/supabase");

const { getIstDateString, getIstParts } = require("../utils/istTime");
const EMP_UPLOAD_BUCKETS = new Set(["employee-documents", "service-reports", "attendance-photos", "installation-images", "complaint-images", "employee-profile-images"]);

exports.getDashboard = async (req, res) => {
    try {
        if (!req.employee) {
            return res.status(404).json({ success: false, message: "Employee profile not found." });
        }
        const empId = req.employee.employee_id;

        const [lifts, complaints, services, attendance, notifications, settingsRows, shifts, openBreaks, leaveBalances, leaveRequests, installations, instProgress, announcements, schedules] = await Promise.all([
            supabase.rest("lifts", {
                query: `select=*,customers(customer_code,building_name,installation_address,users(full_name,phone))&assigned_employee=eq.${encodeURIComponent(empId)}&order=created_at.desc`
            }),
            supabase.rest("complaints", {
                query: `select=*,customers(customer_code,building_name,installation_address,users(full_name,phone)),lifts(lift_name,lift_model,location)&assigned_employee=eq.${encodeURIComponent(empId)}&order=created_at.desc`
            }),
            supabase.rest("services", {
                query: `select=*,customers(customer_code,building_name,installation_address,users(full_name,phone)),lifts(lift_name,lift_model,location)&employee_id=eq.${encodeURIComponent(empId)}&order=scheduled_date.asc,created_at.desc`
            }),
            supabase.rest("attendance", {
                query: `select=*&employee_id=eq.${encodeURIComponent(empId)}&order=attendance_date.desc&limit=45`
            }),
            supabase.rest("notifications", {
                query: `select=*&user_id=eq.${encodeURIComponent(req.user.user_id)}&order=created_at.desc&limit=25`
            }),
            supabase.rest("company_settings", { query: "select=timezone,attendance_policy,company_name&limit=1" }).catch(() => []),
            supabase.rest("shifts", { query: "select=*&is_active=eq.true&order=created_at.asc&limit=5" }).catch(() => []),
            supabase.rest("attendance_breaks", { query: `select=*&employee_id=eq.${encodeURIComponent(empId)}&break_end=is.null&limit=1` }).catch(() => []),
            supabase.rest("leave_balances", { query: `select=*,leave_types(name,code)&employee_id=eq.${encodeURIComponent(empId)}&leave_year=eq.${getIstParts(new Date()).year}` }).catch(() => []),
            supabase.rest("leave_requests", { query: `select=*,leave_types(name,code)&employee_id=eq.${encodeURIComponent(empId)}&order=created_at.desc&limit=20` }).catch(() => []),
            supabase.rest("installations", { query: `select=*,lifts(lift_code,lift_name,lift_model,floors,safety_certified),customers(customer_code,building_name,installation_address,users(full_name,phone))&lead_engineer_id=eq.${encodeURIComponent(empId)}&order=updated_at.desc` }).catch(() => []),
            supabase.rest("installation_progress", { query: "select=*,users(full_name)&order=created_at.desc&limit=150" }).catch(() => []),
            supabase.rest("announcements", { query: "select=*&is_active=eq.true&target_audience=in.(All,Employees)&order=created_at.desc&limit=15" }).catch(() => []),
            supabase.rest("maintenance_schedules", { query: `select=*,lifts(lift_name),customers(building_name,users(full_name))&employee_id=eq.${encodeURIComponent(empId)}&order=due_date.asc` }).catch(() => [])
        ]);

        const settings = (settingsRows && settingsRows[0]) || {};
        const timezone = settings.timezone || "Asia/Kolkata";
        const today = getIstDateString(new Date(), timezone);
        const openSession = (attendance || []).find((a) => a.check_in && !a.check_out) || null;
        const todayAttendance = openSession || (attendance || []).find((a) => a.attendance_date === today) || null;
        const assignedShift = (shifts || []).find((s) => s.shift_id === req.employee.shift_id) || (shifts && shifts[0]) || null;

        return res.status(200).json({
            success: true,
            timezone,
            attendancePolicy: settings.attendance_policy || {},
            user: req.user,
            employee: req.employee,
            assignedShift,
            activeBreak: (openBreaks && openBreaks[0]) || null,
            lifts: lifts || [],
            complaints: complaints || [],
            services: services || [],
            attendance: attendance || [],
            todayAttendance,
            notifications: notifications || [],
            leaveBalances: leaveBalances || [],
            leaveRequests: leaveRequests || [],
            installations: (installations || []).map((inst) => ({
                ...inst,
                timeline: (instProgress || []).filter((p) => p.installation_id === inst.installation_id)
            })),
            announcements: announcements || [],
            maintenanceSchedules: schedules || []
        });
    } catch (err) {
        console.error("employeeController.getDashboard error:", err);
        return res.status(err.statusCode || 500).json({
            success: false,
            message: err.message || "Failed to load employee dashboard."
        });
    }
};

exports.checkIn = async (req, res) => {
    try {
        if (!req.employee) return res.status(404).json({ success: false, message: "Employee profile not found." });
        const today = new Date().toISOString().slice(0, 10);

        const existing = await supabase.rest("attendance", {
            query: `select=*&employee_id=eq.${encodeURIComponent(req.employee.employee_id)}&attendance_date=eq.${today}&limit=1`
        });

        if (existing && existing[0]) {
            return res.status(400).json({ success: false, message: "Already checked in today.", attendance: existing[0] });
        }

        const inserted = await supabase.rest("attendance", {
            method: "POST",
            body: {
                employee_id: req.employee.employee_id,
                attendance_date: today,
                check_in: new Date().toISOString(),
                attendance_status: "Present",
                notes: req.body.notes || null
            }
        });

        return res.status(201).json({ success: true, message: "Checked in successfully.", attendance: inserted && inserted[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.checkOut = async (req, res) => {
    try {
        if (!req.employee) return res.status(404).json({ success: false, message: "Employee profile not found." });
        const today = new Date().toISOString().slice(0, 10);

        const existing = await supabase.rest("attendance", {
            query: `select=*&employee_id=eq.${encodeURIComponent(req.employee.employee_id)}&attendance_date=eq.${today}&limit=1`
        });
        const record = existing && existing[0];
        if (!record) {
            return res.status(400).json({ success: false, message: "You must check in before checking out." });
        }
        if (record.check_out) {
            return res.status(400).json({ success: false, message: "Already checked out today.", attendance: record });
        }

        const checkOutTime = new Date();
        const hours = Number(((checkOutTime - new Date(record.check_in)) / 3600000).toFixed(2));

        const updated = await supabase.rest("attendance", {
            method: "PATCH",
            query: `attendance_id=eq.${encodeURIComponent(record.attendance_id)}`,
            body: {
                check_out: checkOutTime.toISOString(),
                working_hours: hours >= 0 ? hours : 0
            }
        });

        return res.status(200).json({ success: true, message: "Checked out successfully.", attendance: updated && updated[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.updateComplaint = async (req, res) => {
    try {
        const { id } = req.params;
        const rows = await supabase.rest("complaints", {
            query: `select=*&complaint_id=eq.${encodeURIComponent(id)}&assigned_employee=eq.${encodeURIComponent(req.employee.employee_id)}&limit=1`
        });
        if (!rows || !rows[0]) {
            return res.status(403).json({ success: false, message: "Complaint not assigned to you." });
        }

        const patch = {};
        if (req.body.complaint_status) {
            patch.complaint_status = req.body.complaint_status;
            if (["Resolved", "Closed"].includes(req.body.complaint_status)) {
                patch.resolved_at = new Date().toISOString();
            }
        }
        if (req.body.resolution_notes !== undefined) patch.resolution_notes = req.body.resolution_notes;

        const updated = await supabase.rest("complaints", {
            method: "PATCH",
            query: `complaint_id=eq.${encodeURIComponent(id)}`,
            body: patch
        });
        return res.status(200).json({ success: true, complaint: updated && updated[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.updateService = async (req, res) => {
    try {
        const { id } = req.params;
        const rows = await supabase.rest("services", {
            query: `select=*&service_id=eq.${encodeURIComponent(id)}&employee_id=eq.${encodeURIComponent(req.employee.employee_id)}&limit=1`
        });
        if (!rows || !rows[0]) {
            return res.status(403).json({ success: false, message: "Service task not assigned to you." });
        }

        const allowed = ["service_status", "service_notes", "before_image_url", "after_image_url", "proof_image_url", "report_url"];
        const patch = {};
        for (const k of allowed) {
            if (req.body[k] !== undefined) patch[k] = req.body[k];
        }
        if (patch.service_status === "Completed") patch.completed_date = new Date().toISOString();

        const updated = await supabase.rest("services", {
            method: "PATCH",
            query: `service_id=eq.${encodeURIComponent(id)}`,
            body: patch
        });
        return res.status(200).json({ success: true, service: updated && updated[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

const ALLOWED_EMP_MIMES = new Set([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "application/pdf"
]);
const MAX_EMP_DIRECT_BYTES = 10 * 1024 * 1024;

exports.signUpload = async (req, res) => {
    try {
        const { fileName, mimeType, sizeBytes, bucket: requestedBucket } = req.body;
        if (!fileName) {
            return res.status(400).json({ success: false, message: "File name is required." });
        }
        if (sizeBytes && Number(sizeBytes) > MAX_EMP_DIRECT_BYTES) {
            return res.status(413).json({ success: false, message: "File exceeds the 10 MB upload limit." });
        }
        if (mimeType && !ALLOWED_EMP_MIMES.has(String(mimeType).toLowerCase())) {
            return res.status(400).json({ success: false, message: "Unsupported file type. Allowed: JPG, PNG, WEBP, PDF." });
        }
        const bucket = EMP_UPLOAD_BUCKETS.has(requestedBucket) ? requestedBucket : "service-reports";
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
        const bucket = EMP_UPLOAD_BUCKETS.has(requestedBucket) ? requestedBucket : "service-reports";
        const signedUrl = await supabase.createSignedUrl(bucket, objectPath, 60 * 60 * 24 * 7);

        const doc = await supabase.rest("documents", {
            method: "POST",
            body: {
                user_id: req.user.user_id,
                lift_id: lift_id || null,
                document_name: fileName || objectPath.split("/").pop(),
                document_url: signedUrl || objectPath,
                storage_bucket: bucket,
                storage_path: objectPath,
                document_type: document_type || "Service Report"
            }
        });
        return res.status(201).json({
            success: true,
            url: signedUrl,
            path: objectPath,
            document: doc && doc[0]
        });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.uploadServiceAsset = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, message: "No file uploaded." });
        }
        const bucket = EMP_UPLOAD_BUCKETS.has(req.body.bucket) ? req.body.bucket : "service-reports";
        const safeName = `${Date.now()}-${req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
        const objectPath = `${req.user.auth_user_id || req.user.user_id}/${safeName}`;

        await supabase.uploadToStorage(bucket, objectPath, req.file.buffer, req.file.mimetype);
        const signedUrl = await supabase.createSignedUrl(bucket, objectPath, 60 * 60 * 24 * 7);

        const doc = await supabase.rest("documents", {
            method: "POST",
            body: {
                user_id: req.user.user_id,
                lift_id: req.body.lift_id || null,
                document_name: req.file.originalname,
                document_url: signedUrl || objectPath,
                storage_bucket: bucket,
                storage_path: objectPath,
                document_type: req.body.document_type || "Service Report"
            }
        });

        return res.status(201).json({
            success: true,
            url: signedUrl,
            path: objectPath,
            document: doc && doc[0]
        });
    } catch (err) {
        console.error("uploadServiceAsset error:", err);
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.updateProfile = async (req, res) => {
    try {
        const patch = {};
        if (req.body.full_name !== undefined) patch.full_name = req.body.full_name;
        if (req.body.phone !== undefined) patch.phone = req.body.phone;
        const updated = await supabase.rest("users", {
            method: "PATCH",
            query: `user_id=eq.${encodeURIComponent(req.user.user_id)}`,
            body: patch
        });
        return res.status(200).json({ success: true, user: updated && updated[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};
