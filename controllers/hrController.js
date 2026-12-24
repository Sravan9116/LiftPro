const crypto = require("crypto");
const supabase = require("../config/supabase");
const { sendTemplatedEmail } = require("../config/email");
const { getPublicSiteUrl } = require("../config/publicSite");
const { getIstParts } = require("../utils/istTime");

async function logActivity(actorId, action, entityType, entityId, details = {}) {
    await supabase.rest("activity_logs", {
        method: "POST",
        body: {
            actor_id: actorId,
            action,
            entity_type: entityType,
            entity_id: entityId ? String(entityId) : null,
            details
        }
    }).catch(() => {});
}

async function generateNextEmpCode() {
    try {
        const res = await supabase.supabaseFetch("/rest/v1/rpc/erp_next_formatted_code", {
            method: "POST",
            useSecret: true,
            body: { p_seq_name: "seq_lavish_employee_code", p_prefix: "LAV-EMP-" }
        });
        if (typeof res === "string" && res.startsWith("LAV-EMP-")) return res;
    } catch {
        // Fallback if RPC migration 003 hasn't been executed yet
    }
    return `LAV-EMP-${String(Math.floor(1000 + Math.random() * 9000))}`;
}

exports.getOrgMetadata = async (req, res) => {
    try {
        const [departments, designations, branches, shifts, workLocations, leaveTypes, holidays, employees] = await Promise.all([
            supabase.rest("departments", { query: "select=*&order=name.asc" }).catch(() => []),
            supabase.rest("designations", { query: "select=*&order=level_rank.desc,title.asc" }).catch(() => []),
            supabase.rest("branches", { query: "select=*&order=name.asc" }).catch(() => []),
            supabase.rest("shifts", { query: "select=*&order=created_at.asc" }).catch(() => []),
            supabase.rest("work_locations", { query: "select=*&order=location_name.asc" }).catch(() => []),
            supabase.rest("leave_types", { query: "select=*&is_active=eq.true&order=name.asc" }).catch(() => []),
            supabase.rest("holidays", { query: "select=*&order=holiday_date.asc" }).catch(() => []),
            supabase.rest("employees", { query: "select=employee_id,employee_code,department,designation,employee_status,users(user_id,full_name,email,profile_image)&order=created_at.desc" }).catch(() => [])
        ]);

        return res.status(200).json({
            success: true,
            departments: departments || [],
            designations: designations || [],
            branches: branches || [],
            shifts: shifts || [],
            workLocations: workLocations || [],
            leaveTypes: leaveTypes || [],
            holidays: holidays || [],
            employees: employees || []
        });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.createDepartment = async (req, res) => {
    try {
        const { name, code, description } = req.body;
        if (!name) return res.status(400).json({ success: false, message: "Department name is required." });
        const inserted = await supabase.rest("departments", {
            method: "POST",
            body: { name: String(name).trim(), code: code ? String(code).trim().toUpperCase() : null, description: description || null }
        });
        return res.status(201).json({ success: true, department: inserted && inserted[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.createDesignation = async (req, res) => {
    try {
        const { title, department_id, level_rank } = req.body;
        if (!title) return res.status(400).json({ success: false, message: "Designation title is required." });
        const inserted = await supabase.rest("designations", {
            method: "POST",
            body: { title: String(title).trim(), department_id: department_id || null, level_rank: Number(level_rank || 1) }
        });
        return res.status(201).json({ success: true, designation: inserted && inserted[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.createBranch = async (req, res) => {
    try {
        const { name, code, address, city, state, pincode, phone } = req.body;
        if (!name) return res.status(400).json({ success: false, message: "Branch name is required." });
        const inserted = await supabase.rest("branches", {
            method: "POST",
            body: { name: String(name).trim(), code: code || null, address: address || null, city: city || null, state: state || null, pincode: pincode || null, phone: phone || null }
        });
        return res.status(201).json({ success: true, branch: inserted && inserted[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.createHoliday = async (req, res) => {
    try {
        const { holiday_date, title, holiday_type } = req.body;
        if (!holiday_date || !title) return res.status(400).json({ success: false, message: "Date and holiday title are required." });
        const inserted = await supabase.rest("holidays", {
            method: "POST",
            body: { holiday_date, title: String(title).trim(), holiday_type: holiday_type || "Public" }
        });
        return res.status(201).json({ success: true, holiday: inserted && inserted[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.deleteHoliday = async (req, res) => {
    try {
        await supabase.rest("holidays", { method: "DELETE", query: `holiday_id=eq.${encodeURIComponent(req.params.id)}` });
        return res.status(200).json({ success: true });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

// ================= FULL EMPLOYEE ONBOARDING & LIFECYCLE =================
exports.createFullEmployee = async (req, res) => {
    try {
        const b = req.body || {};
        const fullName = String(b.full_name || "").trim();
        const email = String(b.email || "").trim().toLowerCase();
        if (!fullName || !email) {
            return res.status(400).json({ success: false, message: "Full name and email are required." });
        }

        const assignedRole = b.role === "Super Administrator" && req.user.role === "Super Administrator"
            ? "Super Administrator"
            : (b.role === "Administrator" ? "Administrator" : "Employee");

        // Never email plaintext passwords; use internal strong secret only if password field wasn't manually provided
        const tempSecret = b.password && String(b.password).length >= 6
            ? String(b.password)
            : crypto.randomBytes(18).toString("base64url");

        const existingAuthOrUser = await supabase.rest("users", {
            query: `select=*&email=eq.${encodeURIComponent(email)}&limit=1`
        });

        let authUserId = existingAuthOrUser && existingAuthOrUser[0] ? existingAuthOrUser[0].auth_user_id : null;
        if (!authUserId) {
            const authUser = await supabase.supabaseFetch("/auth/v1/admin/users", {
                method: "POST",
                useSecret: true,
                body: {
                    email,
                    password: tempSecret,
                    email_confirm: true,
                    user_metadata: {
                        full_name: fullName,
                        phone: b.phone ? String(b.phone).trim() : null
                    }
                }
            });
            authUserId = authUser.id;
        }

        let appUser = existingAuthOrUser && existingAuthOrUser[0];
        if (appUser) {
            const upd = await supabase.rest("users", {
                method: "PATCH",
                query: `user_id=eq.${encodeURIComponent(appUser.user_id)}`,
                body: {
                    auth_user_id: authUserId,
                    full_name: fullName,
                    phone: b.phone || appUser.phone,
                    role: assignedRole,
                    account_status: "Active"
                }
            });
            appUser = upd && upd[0];
            if (assignedRole !== "Customer") {
                await supabase.rest("customers", { method: "DELETE", query: `user_id=eq.${encodeURIComponent(appUser.user_id)}` }).catch(() => {});
            }
        } else {
            const ins = await supabase.rest("users", {
                method: "POST",
                body: {
                    auth_user_id: authUserId,
                    full_name: fullName,
                    email,
                    phone: b.phone ? String(b.phone).trim() : null,
                    role: assignedRole,
                    account_status: "Active"
                }
            });
            appUser = ins && ins[0];
        }

        let employee = null;
        if (assignedRole === "Employee" && appUser) {
            const empCode = await generateNextEmpCode();
            const empBody = {
                user_id: appUser.user_id,
                employee_code: empCode,
                department: b.department || "Field Engineering",
                designation: b.designation || "Service Engineer",
                joining_date: b.joining_date || new Date().toISOString().slice(0, 10),
                salary: b.basic_salary ? Number(b.basic_salary) : (b.salary ? Number(b.salary) : null),
                employee_status: b.employee_status || "Active",
                dob: b.dob || null,
                gender: b.gender || null,
                alt_phone: b.alt_phone || null,
                residential_address: b.residential_address || null,
                city: b.city || null,
                state: b.state || null,
                pincode: b.pincode || null,
                emergency_contact_name: b.emergency_contact_name || null,
                emergency_contact_phone: b.emergency_contact_phone || null,
                blood_group: b.blood_group || null,
                department_id: b.department_id || null,
                designation_id: b.designation_id || null,
                branch_id: b.branch_id || null,
                work_location_id: b.work_location_id || null,
                shift_id: b.shift_id || null,
                reporting_manager_id: b.reporting_manager_id || null,
                employment_type: b.employment_type || "Full-Time",
                work_location_text: b.work_location_text || null,
                experience_years: b.experience_years ? Number(b.experience_years) : 0,
                skills: Array.isArray(b.skills) ? b.skills : (b.skills ? String(b.skills).split(",").map(s => s.trim()).filter(Boolean) : []),
                probation_months: b.probation_months ? Number(b.probation_months) : 6
            };

            const insEmp = await supabase.rest("employees", { method: "POST", body: empBody });
            employee = insEmp && insEmp[0];

            if (employee) {
                // Initialize Salary Structure if basic/allowances provided
                if (b.basic_salary !== undefined || b.salary !== undefined) {
                    await supabase.rest("salary_structures", {
                        method: "POST",
                        body: {
                            employee_id: employee.employee_id,
                            basic_salary: Number(b.basic_salary || b.salary || 0),
                            hra: Number(b.hra || 0),
                            travel_allowance: Number(b.travel_allowance || 0),
                            medical_allowance: Number(b.medical_allowance || 0),
                            other_allowances: Number(b.other_allowances || 0),
                            overtime_rate_hr: Number(b.overtime_rate_hr || 0),
                            payment_frequency: b.payment_frequency || "Monthly",
                            bank_name: b.bank_name || null,
                            bank_account_last4: b.bank_account_last4 || null,
                            ifsc_code: b.ifsc_code || null
                        }
                    }).catch(() => {});
                }

                // Allocate default annual leave balances for current year
                const year = getIstParts(new Date()).year;
                const leaveTypes = await supabase.rest("leave_types", { query: "select=*&is_active=eq.true" }).catch(() => []);
                for (const lt of leaveTypes || []) {
                    await supabase.rest("leave_balances", {
                        method: "POST",
                        body: {
                            employee_id: employee.employee_id,
                            leave_type_id: lt.leave_type_id,
                            leave_year: year,
                            allocated: lt.annual_quota,
                            used: 0
                        }
                    }).catch(() => {});
                }
            }
        }

        // Trigger password setup / invitation link without ever sending plaintext passwords
        const siteUrl = getPublicSiteUrl(req, { required: false }) || "";
        await supabase.supabaseFetch(
            `/auth/v1/recover?redirect_to=${encodeURIComponent(`${siteUrl || ""}/pages/forgot.html`)}`,
            { method: "POST", useSecret: false, body: { email } }
        ).catch(() => {});

        await sendTemplatedEmail({
            to: email,
            subject: assignedRole === "Employee"
                ? `Welcome to LAVISH — Engineering Portal Invitation (${(employee && employee.employee_code) || "STAFF"})`
                : `LAVISH Enterprise Control — ${assignedRole} Access Granted`,
            template: assignedRole === "Employee" ? "employee-invitation" : "admin-invitation",
            vars: {
                SITE_URL: siteUrl,
                FULL_NAME: fullName,
                EMAIL: email,
                ROLE: assignedRole,
                EMPLOYEE_CODE: (employee && employee.employee_code) || "ADMIN",
                DEPARTMENT: (employee && employee.department) || "Operations",
                DESIGNATION: (employee && employee.designation) || assignedRole,
                LOGIN_URL: siteUrl ? `${siteUrl}/pages/login.html` : "/pages/login.html",
                RESET_URL: siteUrl ? `${siteUrl}/pages/forgot.html` : "/pages/forgot.html"
            }
        }).catch(() => {});

        await logActivity(req.user.user_id, `Created ${assignedRole}`, "employees", employee ? employee.employee_id : appUser.user_id, {
            employee_code: employee && employee.employee_code,
            email
        });

        return res.status(201).json({
            success: true,
            message: `${assignedRole} provisioned cleanly. Invitation & password setup instructions sent.`,
            user: appUser,
            employee
        });
    } catch (err) {
        console.error("createFullEmployee error:", err);
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.getEmployeeDetail = async (req, res) => {
    try {
        const { id } = req.params;
        const [empRows, salaryRows, leaveRows, attRows, docRows, perfRows, lifts, complaints, services] = await Promise.all([
            supabase.rest("employees", { query: `select=*,users(*),shifts(*),work_locations(*)&employee_id=eq.${encodeURIComponent(id)}&limit=1` }),
            supabase.rest("salary_structures", { query: `select=*&employee_id=eq.${encodeURIComponent(id)}&limit=1` }).catch(() => []),
            supabase.rest("leave_requests", { query: `select=*,leave_types(name,code)&employee_id=eq.${encodeURIComponent(id)}&order=created_at.desc` }).catch(() => []),
            supabase.rest("attendance", { query: `select=*&employee_id=eq.${encodeURIComponent(id)}&order=attendance_date.desc&limit=60` }).catch(() => []),
            supabase.rest("employee_documents", { query: `select=*&employee_id=eq.${encodeURIComponent(id)}&order=uploaded_at.desc` }).catch(() => []),
            supabase.rest("employee_performance", { query: `select=*&employee_id=eq.${encodeURIComponent(id)}&order=created_at.desc` }).catch(() => []),
            supabase.rest("lifts", { query: `select=lift_id,lift_name,lift_model,lift_status&assigned_employee=eq.${encodeURIComponent(id)}` }).catch(() => []),
            supabase.rest("complaints", { query: `select=complaint_id,complaint_number,complaint_title,complaint_status,priority&assigned_employee=eq.${encodeURIComponent(id)}` }).catch(() => []),
            supabase.rest("services", { query: `select=service_id,service_number,service_type,service_status,scheduled_date&employee_id=eq.${encodeURIComponent(id)}` }).catch(() => [])
        ]);

        if (!empRows || !empRows[0]) return res.status(404).json({ success: false, message: "Employee not found." });

        return res.status(200).json({
            success: true,
            employee: empRows[0],
            salaryStructure: (salaryRows && salaryRows[0]) || null,
            leaves: leaveRows || [],
            attendance: attRows || [],
            documents: docRows || [],
            performance: perfRows || [],
            assignedWork: { lifts: lifts || [], complaints: complaints || [], services: services || [] }
        });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.changeEmployeeLifecycle = async (req, res) => {
    try {
        const { id } = req.params;
        const { action, reason } = req.body;
        const rows = await supabase.rest("employees", { query: `select=*&employee_id=eq.${encodeURIComponent(id)}&limit=1` });
        const emp = rows && rows[0];
        if (!emp) return res.status(404).json({ success: false, message: "Employee not found." });

        let empStatus = emp.employee_status;
        let userStatus = "Active";
        const empPatch = {};

        if (action === "Suspend") {
            empStatus = "Suspended";
            userStatus = "Suspended";
        } else if (action === "Archive") {
            empStatus = "Archived";
            userStatus = "Inactive";
            empPatch.archived_at = new Date().toISOString();
            empPatch.archived_by = req.user.user_id;
        } else if (action === "Reactivate") {
            empStatus = "Active";
            userStatus = "Active";
            empPatch.archived_at = null;
        } else {
            return res.status(400).json({ success: false, message: "Invalid lifecycle action." });
        }

        empPatch.employee_status = empStatus;
        await supabase.rest("employees", { method: "PATCH", query: `employee_id=eq.${encodeURIComponent(id)}`, body: empPatch });
        await supabase.rest("users", { method: "PATCH", query: `user_id=eq.${encodeURIComponent(emp.user_id)}`, body: { account_status: userStatus } });
        await logActivity(req.user.user_id, `${action} Employee`, "employees", id, { reason: reason || null });

        return res.status(200).json({ success: true, message: `Employee status updated to ${empStatus}.` });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.addPerformanceReview = async (req, res) => {
    try {
        const { employee_id, period_label, tasks_completed, sla_score, customer_rating, remarks } = req.body;
        if (!employee_id || !period_label) return res.status(400).json({ success: false, message: "Employee and review period required." });
        const inserted = await supabase.rest("employee_performance", {
            method: "POST",
            body: {
                employee_id,
                period_label,
                tasks_completed: Number(tasks_completed || 0),
                sla_score: Number(sla_score || 100),
                customer_rating: Number(customer_rating || 5),
                reviewer_id: req.user.user_id,
                remarks: remarks || null
            }
        });
        if (customer_rating) {
            await supabase.rest("employees", {
                method: "PATCH",
                query: `employee_id=eq.${encodeURIComponent(employee_id)}`,
                body: { rating: Number(customer_rating) }
            }).catch(() => {});
        }
        return res.status(201).json({ success: true, review: inserted && inserted[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

// ================= LEAVE MANAGEMENT =================
exports.getEmployeeLeavesAndBalances = async (req, res) => {
    try {
        const empId = req.employee && req.employee.employee_id;
        if (!empId) return res.status(404).json({ success: false, message: "Employee profile not found." });
        const year = getIstParts(new Date()).year;

        const [types, balances, requests] = await Promise.all([
            supabase.rest("leave_types", { query: "select=*&is_active=eq.true&order=name.asc" }),
            supabase.rest("leave_balances", { query: `select=*,leave_types(name,code,is_paid)&employee_id=eq.${encodeURIComponent(empId)}&leave_year=eq.${year}` }),
            supabase.rest("leave_requests", { query: `select=*,leave_types(name,code,is_paid)&employee_id=eq.${encodeURIComponent(empId)}&order=created_at.desc` })
        ]);

        return res.status(200).json({
            success: true,
            leaveTypes: types || [],
            balances: balances || [],
            requests: requests || []
        });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.applyLeave = async (req, res) => {
    try {
        if (!req.employee) return res.status(404).json({ success: false, message: "Employee profile not found." });
        const empId = req.employee.employee_id;
        const { leave_type_id, start_date, end_date, is_half_day, reason, supporting_doc_url, alt_contact } = req.body;
        if (!leave_type_id || !start_date || !end_date || !reason) {
            return res.status(400).json({ success: false, message: "Leave type, dates, and reason are required." });
        }

        const sd = new Date(start_date);
        const ed = new Date(end_date);
        if (Number.isNaN(sd.getTime()) || Number.isNaN(ed.getTime()) || ed < sd) {
            return res.status(400).json({ success: false, message: "End date must be on or after start date." });
        }

        // Prevent overlapping active/approved leave requests
        const overlaps = await supabase.rest("leave_requests", {
            query: `select=leave_id,start_date,end_date,status&employee_id=eq.${encodeURIComponent(empId)}&status=in.(Pending,Approved)&start_date=lte.${end_date}&end_date=gte.${start_date}&limit=1`
        });
        if (overlaps && overlaps[0]) {
            return res.status(409).json({
                success: false,
                message: `Overlapping leave request already exists (${overlaps[0].start_date} to ${overlaps[0].end_date}).`
            });
        }

        const daysCount = is_half_day ? 0.5 : (Math.round((ed - sd) / 86400000) + 1);
        const typeRows = await supabase.rest("leave_types", { query: `select=*&leave_type_id=eq.${encodeURIComponent(leave_type_id)}&limit=1` });
        const lt = typeRows && typeRows[0];
        if (!lt) return res.status(404).json({ success: false, message: "Invalid leave type." });

        const year = sd.getUTCFullYear();
        const balRows = await supabase.rest("leave_balances", {
            query: `select=*&employee_id=eq.${encodeURIComponent(empId)}&leave_type_id=eq.${encodeURIComponent(leave_type_id)}&leave_year=eq.${year}&limit=1`
        });
        const remaining = balRows && balRows[0] ? Number(balRows[0].allocated) - Number(balRows[0].used) : Number(lt.annual_quota || 12);
        if (lt.is_paid && remaining < daysCount) {
            return res.status(400).json({
                success: false,
                message: `Insufficient ${lt.name} balance (${remaining} available, ${daysCount} requested).`
            });
        }

        const inserted = await supabase.rest("leave_requests", {
            method: "POST",
            body: {
                employee_id: empId,
                leave_type_id,
                start_date,
                end_date,
                days_count: daysCount,
                is_half_day: Boolean(is_half_day),
                reason: String(reason).trim(),
                supporting_doc_url: supporting_doc_url || null,
                reporting_manager: req.employee.reporting_manager_id || null,
                alt_contact: alt_contact || null,
                status: "Pending"
            }
        });

        const admins = await supabase.rest("users", {
            query: "select=user_id,email&role=in.(Super%20Administrator,Administrator)&account_status=eq.Active"
        }).catch(() => []);
        const siteUrl = getPublicSiteUrl(req, { required: false }) || "";
        for (const a of admins || []) {
            await supabase.rest("notifications", {
                method: "POST",
                body: {
                    user_id: a.user_id,
                    title: "New Leave Request",
                    message: `${req.user.full_name} applied for ${daysCount} day(s) of ${lt.name} (${start_date}).`,
                    notification_type: "leave_request",
                    metadata: { leave_id: inserted && inserted[0] && inserted[0].leave_id }
                }
            }).catch(() => {});
            await sendTemplatedEmail({
                to: a.email,
                subject: `LAVISH Leave Request — ${req.user.full_name} (${lt.name})`,
                template: "leave-submitted",
                vars: {
                    SITE_URL: siteUrl,
                    EMPLOYEE_NAME: req.user.full_name,
                    EMPLOYEE_CODE: req.employee.employee_code,
                    LEAVE_TYPE: lt.name,
                    DATES: `${start_date} to ${end_date} (${daysCount} day(s))`,
                    PORTAL_URL: siteUrl ? `${siteUrl}/pages/admin/admin-dashboard.html#leave` : "/pages/admin/admin-dashboard.html#leave"
                }
            }).catch(() => {});
        }

        return res.status(201).json({ success: true, message: "Leave application submitted.", request: inserted && inserted[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.listAdminLeaves = async (req, res) => {
    try {
        const leaves = await supabase.rest("leave_requests", {
            query: "select=*,leave_types(name,code,is_paid),employees(employee_code,department,users(full_name,email))&order=created_at.desc"
        });
        return res.status(200).json({ success: true, leaves: leaves || [] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.decideLeave = async (req, res) => {
    try {
        const { id } = req.params;
        const { status, reviewer_remarks } = req.body;
        if (!["Approved", "Rejected"].includes(status)) {
            return res.status(400).json({ success: false, message: "Status must be Approved or Rejected." });
        }

        // Concurrency-safe RPC atomically updates balance + calendar + notification
        const rpcRes = await supabase.supabaseFetch("/rest/v1/rpc/erp_decide_leave_request", {
            method: "POST",
            useSecret: true,
            body: {
                p_leave_id: id,
                p_reviewer_id: req.user.user_id,
                p_decision: status,
                p_remarks: reviewer_remarks || null
            }
        });

        await logActivity(req.user.user_id, `${status} Leave Request`, "leave_requests", id, { reviewer_remarks });

        const rows = await supabase.rest("leave_requests", {
            query: `select=*,leave_types(name),employees(employee_code,users(full_name,email))&leave_id=eq.${encodeURIComponent(id)}&limit=1`
        }).catch(() => []);
        const lr = rows && rows[0];
        if (lr && lr.employees && lr.employees.users && lr.employees.users.email) {
            const siteUrl = getPublicSiteUrl(req, { required: false }) || "";
            await sendTemplatedEmail({
                to: lr.employees.users.email,
                subject: `LAVISH Leave Application ${status}`,
                template: status === "Approved" ? "leave-approved" : "leave-rejected",
                vars: {
                    SITE_URL: siteUrl,
                    FULL_NAME: lr.employees.users.full_name,
                    LEAVE_TYPE: (lr.leave_types && lr.leave_types.name) || "Leave",
                    DATES: `${lr.start_date} to ${lr.end_date}`,
                    REMARKS: reviewer_remarks || "Reviewed by administration",
                    PORTAL_URL: siteUrl ? `${siteUrl}/pages/employee/employee-dashboard.html#leave` : "/pages/employee/employee-dashboard.html#leave"
                }
            }).catch(() => {});
        }

        return res.status(200).json({ success: true, message: `Leave request ${status.toLowerCase()}.`, result: rpcRes });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

// ================= SALARY STRUCTURES, CONFIGURABLE PAYROLL & EXPENSES =================
exports.upsertSalaryStructure = async (req, res) => {
    try {
        const { employee_id } = req.params;
        const b = req.body || {};
        const payload = {
            employee_id,
            basic_salary: Number(b.basic_salary || 0),
            hra: Number(b.hra || 0),
            travel_allowance: Number(b.travel_allowance || 0),
            medical_allowance: Number(b.medical_allowance || 0),
            other_allowances: Number(b.other_allowances || 0),
            overtime_rate_hr: Number(b.overtime_rate_hr || 0),
            deductions_config: b.deductions_config || {},
            payment_frequency: b.payment_frequency || "Monthly",
            bank_name: b.bank_name || null,
            bank_account_last4: b.bank_account_last4 || null,
            ifsc_code: b.ifsc_code || null,
            updated_at: new Date().toISOString()
        };

        const saved = await supabase.rest("salary_structures", {
            method: "POST",
            prefer: "return=representation,resolution=merge-duplicates",
            query: "on_conflict=employee_id",
            body: payload
        });
        await logActivity(req.user.user_id, "Updated Salary Structure", "salary_structures", employee_id);
        return res.status(200).json({ success: true, salaryStructure: saved && saved[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.generateMonthlyPayroll = async (req, res) => {
    try {
        const payMonth = Number(req.body.pay_month || getIstParts(new Date()).month);
        const payYear = Number(req.body.pay_year || getIstParts(new Date()).year);
        const incentivesMap = req.body.incentives || {};
        const bonusMap = req.body.bonuses || {};
        const advancesMap = req.body.advances || {};

        const startStr = `${payYear}-${String(payMonth).padStart(2, "0")}-01`;
        const lastDay = new Date(payYear, payMonth, 0).getDate();
        const endStr = `${payYear}-${String(payMonth).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;

        const [employees, structures, attRows, leaveRows, expenses, settingsRows] = await Promise.all([
            supabase.rest("employees", { query: "select=employee_id,employee_code,salary,employee_status,users(user_id,full_name)&employee_status=neq.Archived" }),
            supabase.rest("salary_structures", { query: "select=*" }),
            supabase.rest("attendance", { query: `select=*&attendance_date=gte.${startStr}&attendance_date=lte.${endStr}` }),
            supabase.rest("leave_requests", { query: `select=*,leave_types(is_paid)&status=eq.Approved&start_date=lte.${endStr}&end_date=gte.${startStr}` }),
            supabase.rest("expenses", { query: `select=*&status=eq.Approved&expense_date=gte.${startStr}&expense_date=lte.${endStr}` }).catch(() => []),
            supabase.rest("company_settings", { query: "select=payroll_policy&limit=1" }).catch(() => [])
        ]);

        const policy = (settingsRows && settingsRows[0] && settingsRows[0].payroll_policy) || {};
        const defaultWorkingDays = Number(policy.default_working_days || 26);

        const structMap = new Map((structures || []).map((s) => [s.employee_id, s]));
        const generated = [];

        for (const emp of employees || []) {
            const st = structMap.get(emp.employee_id) || {
                basic_salary: Number(emp.salary || 0),
                hra: 0,
                travel_allowance: 0,
                medical_allowance: 0,
                other_allowances: 0,
                overtime_rate_hr: 0,
                deductions_config: {}
            };

            const empAtt = (attRows || []).filter((a) => a.employee_id === emp.employee_id);
            let presentDays = 0;
            let otHours = 0;
            for (const a of empAtt) {
                if (["Present", "Late", "Overtime", "Work From Home", "Field Duty"].includes(a.attendance_status)) {
                    presentDays += 1;
                } else if (a.attendance_status === "Half Day") {
                    presentDays += 0.5;
                }
                otHours += Number(a.overtime_hours || 0);
            }

            let paidLeaveDays = 0;
            let unpaidLeaveDays = 0;
            for (const l of (leaveRows || []).filter((x) => x.employee_id === emp.employee_id)) {
                if (l.leave_types && l.leave_types.is_paid) paidLeaveDays += Number(l.days_count || 0);
                else unpaidLeaveDays += Number(l.days_count || 0);
            }

            const reimbTotal = (expenses || [])
                .filter((x) => x.employee_id === emp.employee_id)
                .reduce((sum, x) => sum + Number(x.amount || 0), 0);

            const basicAmt = Number(st.basic_salary || 0);
            const allowancesAmt = Number(st.hra || 0) + Number(st.travel_allowance || 0) + Number(st.medical_allowance || 0) + Number(st.other_allowances || 0);
            const otAmt = Number((otHours * Number(st.overtime_rate_hr || 0)).toFixed(2));
            const incAmt = Number(incentivesMap[emp.employee_id] || 0);
            const bonusAmt = Number(bonusMap[emp.employee_id] || 0);
            const advAmt = Number(advancesMap[emp.employee_id] || 0);

            const dailyBase = defaultWorkingDays > 0 ? (basicAmt + allowancesAmt) / defaultWorkingDays : 0;
            const unpaidDed = Number((unpaidLeaveDays * dailyBase).toFixed(2));

            // Sum ONLY admin-configured policy deductions (never hardcoded statutory rates)
            let statutoryDed = 0;
            const dedCfg = st.deductions_config || {};
            for (const v of Object.values(dedCfg)) {
                statutoryDed += Number(v || 0);
            }

            const grossPay = Number((basicAmt + allowancesAmt + otAmt + incAmt + bonusAmt + reimbTotal).toFixed(2));
            const netPay = Math.max(0, Number((grossPay - unpaidDed - statutoryDed - advAmt).toFixed(2)));

            const existingRows = await supabase.rest("payroll", {
                query: `select=payroll_id,payroll_status&employee_id=eq.${encodeURIComponent(emp.employee_id)}&pay_month=eq.${payMonth}&pay_year=eq.${payYear}&limit=1`
            });
            if (existingRows && existingRows[0] && ["Locked", "Paid"].includes(existingRows[0].payroll_status)) {
                continue; // Do not overwrite locked or paid payroll
            }

            const saved = await supabase.rest("payroll", {
                method: "POST",
                prefer: "return=representation,resolution=merge-duplicates",
                query: "on_conflict=employee_id,pay_month,pay_year",
                body: {
                    employee_id: emp.employee_id,
                    pay_month: payMonth,
                    pay_year: payYear,
                    working_days: defaultWorkingDays,
                    present_days: presentDays,
                    paid_leave_days: paidLeaveDays,
                    unpaid_leave_days: unpaidLeaveDays,
                    overtime_hours: Number(otHours.toFixed(2)),
                    basic_amount: basicAmt,
                    allowances_amount: allowancesAmt,
                    incentives_amount: incAmt,
                    bonus_amount: bonusAmt,
                    overtime_amount: otAmt,
                    reimbursements: reimbTotal,
                    unpaid_deduction: unpaidDed,
                    statutory_deductions: Number(statutoryDed.toFixed(2)),
                    advance_deduction: advAmt,
                    gross_pay: grossPay,
                    net_pay: netPay,
                    breakdown: {
                        hra: Number(st.hra || 0),
                        travel_allowance: Number(st.travel_allowance || 0),
                        medical_allowance: Number(st.medical_allowance || 0),
                        other_allowances: Number(st.other_allowances || 0),
                        configured_deductions: dedCfg
                    },
                    payroll_status: "Draft"
                }
            });
            if (saved && saved[0]) generated.push(saved[0]);
        }

        await logActivity(req.user.user_id, "Generated Monthly Payroll", "payroll", `${payYear}-${payMonth}`, { count: generated.length });
        return res.status(200).json({ success: true, count: generated.length, payroll: generated });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.listAdminPayroll = async (req, res) => {
    try {
        const payroll = await supabase.rest("payroll", {
            query: "select=*,employees(employee_code,department,designation,users(full_name,email))&order=pay_year.desc,pay_month.desc,created_at.desc"
        });
        return res.status(200).json({ success: true, payroll: payroll || [] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.updatePayrollStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { payroll_status } = req.body;
        if (!["Approved", "Locked", "Paid"].includes(payroll_status)) {
            return res.status(400).json({ success: false, message: "Invalid payroll status transition." });
        }

        const existing = await supabase.rest("payroll", {
            query: `select=*,employees(employee_code,user_id,users(full_name,email))&payroll_id=eq.${encodeURIComponent(id)}&limit=1`
        });
        const rec = existing && existing[0];
        if (!rec) return res.status(404).json({ success: false, message: "Payroll record not found." });
        if (rec.payroll_status === "Paid") return res.status(400).json({ success: false, message: "Payroll is already paid and finalized." });
        if (rec.payroll_status === "Locked" && payroll_status === "Approved") {
            return res.status(400).json({ success: false, message: "Locked payroll cannot be reverted to Approved." });
        }

        const patch = { payroll_status };
        if (payroll_status === "Approved") {
            patch.approved_by = req.user.user_id;
            patch.approved_at = new Date().toISOString();
        } else if (payroll_status === "Locked") {
            patch.locked_at = new Date().toISOString();
        } else if (payroll_status === "Paid") {
            patch.paid_at = new Date().toISOString();
        }

        const updated = await supabase.rest("payroll", { method: "PATCH", query: `payroll_id=eq.${encodeURIComponent(id)}`, body: patch });

        // Create payslip record & notify employee cleanly when Paid or Locked
        if (["Locked", "Paid"].includes(payroll_status)) {
            const slipNumber = `LAV-PAY-${rec.pay_year}${String(rec.pay_month).padStart(2, "0")}-${rec.employees.employee_code}`;
            await supabase.rest("payslips", {
                method: "POST",
                prefer: "return=representation,resolution=merge-duplicates",
                query: "on_conflict=payroll_id",
                body: {
                    payroll_id: rec.payroll_id,
                    employee_id: rec.employee_id,
                    slip_number: slipNumber
                }
            }).catch(() => {});

            if (rec.employees && rec.employees.user_id) {
                await supabase.rest("notifications", {
                    method: "POST",
                    body: {
                        user_id: rec.employees.user_id,
                        title: "Salary Slip Available",
                        message: `Your payslip for ${String(rec.pay_month).padStart(2, "0")}/${rec.pay_year} is now available in the portal.`,
                        notification_type: "payslip",
                        metadata: { payroll_id: rec.payroll_id }
                    }
                }).catch(() => {});

                if (rec.employees.users && rec.employees.users.email) {
                    const siteUrl = getPublicSiteUrl(req, { required: false }) || "";
                    // Strictly omit salary amounts in email body; use authenticated portal link only
                    await sendTemplatedEmail({
                        to: rec.employees.users.email,
                        subject: `LAVISH Payslip Available — ${String(rec.pay_month).padStart(2, "0")}/${rec.pay_year}`,
                        template: "payslip-available",
                        vars: {
                            SITE_URL: siteUrl,
                            FULL_NAME: rec.employees.users.full_name,
                            PERIOD: `${String(rec.pay_month).padStart(2, "0")}/${rec.pay_year}`,
                            PORTAL_URL: siteUrl ? `${siteUrl}/pages/employee/employee-dashboard.html#payslips` : "/pages/employee/employee-dashboard.html#payslips"
                        }
                    }).catch(() => {});
                }
            }
        }

        await logActivity(req.user.user_id, `Payroll Marked ${payroll_status}`, "payroll", id);
        return res.status(200).json({ success: true, payroll: updated && updated[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.getEmployeeOwnPayslips = async (req, res) => {
    try {
        if (!req.employee) return res.status(404).json({ success: false, message: "Employee profile not found." });
        const empId = req.employee.employee_id;
        const [payroll, payslips, salaryStruct] = await Promise.all([
            supabase.rest("payroll", { query: `select=*&employee_id=eq.${encodeURIComponent(empId)}&payroll_status=in.(Approved,Locked,Paid)&order=pay_year.desc,pay_month.desc` }),
            supabase.rest("payslips", { query: `select=*&employee_id=eq.${encodeURIComponent(empId)}&order=created_at.desc` }),
            supabase.rest("salary_structures", { query: `select=*&employee_id=eq.${encodeURIComponent(empId)}&limit=1` })
        ]);
        return res.status(200).json({
            success: true,
            payroll: payroll || [],
            payslips: payslips || [],
            salaryStructure: (salaryStruct && salaryStruct[0]) || null
        });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.submitExpense = async (req, res) => {
    try {
        const { category, title, amount, expense_date, receipt_url, notes } = req.body;
        if (!category || !title || amount === undefined) return res.status(400).json({ success: false, message: "Category, title, and amount are required." });
        const inserted = await supabase.rest("expenses", {
            method: "POST",
            body: {
                employee_id: req.employee ? req.employee.employee_id : null,
                category,
                title: String(title).trim(),
                amount: Number(amount),
                expense_date: expense_date || new Date().toISOString().slice(0, 10),
                receipt_url: receipt_url || null,
                notes: notes || null,
                status: ["Super Administrator", "Administrator"].includes(req.user.role) ? "Approved" : "Pending"
            }
        });
        return res.status(201).json({ success: true, expense: inserted && inserted[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.listExpenses = async (req, res) => {
    try {
        let query = "select=*,employees(employee_code,users(full_name))&order=created_at.desc";
        if (req.user.role === "Employee" && req.employee) {
            query += `&employee_id=eq.${encodeURIComponent(req.employee.employee_id)}`;
        }
        const expenses = await supabase.rest("expenses", { query });
        return res.status(200).json({ success: true, expenses: expenses || [] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.decideExpense = async (req, res) => {
    try {
        const { status, notes } = req.body;
        if (!["Approved", "Rejected", "Reimbursed"].includes(status)) {
            return res.status(400).json({ success: false, message: "Invalid expense status." });
        }
        const updated = await supabase.rest("expenses", {
            method: "PATCH",
            query: `expense_id=eq.${encodeURIComponent(req.params.id)}`,
            body: { status, reviewed_by: req.user.user_id, notes: notes || null }
        });
        return res.status(200).json({ success: true, expense: updated && updated[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};
