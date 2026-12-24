const supabase = require("../config/supabase");
const { sendEmail, sendTemplatedEmail } = require("../config/email");
const { getPublicSiteUrl } = require("../config/publicSite");
const { getIstDateString, getIstParts } = require("../utils/istTime");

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

function resolveDateRange(preset, customStart, customEnd) {
    const now = new Date();
    const todayIst = getIstDateString(now);
    const [y, m, d] = todayIst.split("-").map(Number);

    const toIsoDate = (dt) => dt.toISOString().slice(0, 10);
    if (customStart || customEnd) {
        return { startDate: customStart || "2000-01-01", endDate: customEnd || todayIst };
    }
    if (preset === "today") return { startDate: todayIst, endDate: todayIst };
    if (preset === "yesterday") {
        const ydt = new Date(Date.UTC(y, m - 1, d - 1));
        const s = toIsoDate(ydt);
        return { startDate: s, endDate: s };
    }
    if (preset === "7d") {
        return { startDate: toIsoDate(new Date(Date.UTC(y, m - 1, d - 6))), endDate: todayIst };
    }
    if (preset === "30d") {
        return { startDate: toIsoDate(new Date(Date.UTC(y, m - 1, d - 29))), endDate: todayIst };
    }
    if (preset === "prev_month") {
        const s = new Date(Date.UTC(y, m - 2, 1));
        const e = new Date(Date.UTC(y, m - 1, 0));
        return { startDate: toIsoDate(s), endDate: toIsoDate(e) };
    }
    if (preset === "fy") {
        const fyStartYear = m >= 4 ? y : y - 1;
        return { startDate: `${fyStartYear}-04-01`, endDate: `${fyStartYear + 1}-03-31` };
    }
    // Default current month
    return { startDate: `${y}-${String(m).padStart(2, "0")}-01`, endDate: todayIst };
}

exports.getDashboard = async (req, res) => {
    try {
        const { preset = "month", startDate, endDate } = req.query || {};
        const range = resolveDateRange(preset, startDate, endDate);
        const todayIst = getIstDateString(new Date());
        const istParts = getIstParts(new Date());

        const [
            usersRows,
            customers,
            employees,
            lifts,
            complaints,
            quotations,
            services,
            invoices,
            payments,
            contactMessages,
            attendanceRows,
            leaveRows,
            installations,
            amcContracts,
            expensesRows,
            payrollRows,
            materialRequests
        ] = await Promise.all([
            supabase.rest("users", { query: "select=user_id,role,account_status,created_at" }),
            supabase.rest("customers", { query: "select=customer_id,amc_status,building_name,created_at,users(account_status)" }),
            supabase.rest("employees", { query: "select=*,users(full_name,email,phone,profile_image,account_status)" }),
            supabase.rest("lifts", { query: "select=lift_id,lift_status,lift_type,created_at" }),
            supabase.rest("complaints", { query: "select=*,customers(building_name,users(full_name)),lifts(lift_name)" }),
            supabase.rest("quotation_requests", { query: "select=quotation_id,quotation_status,quoted_amount,created_at" }),
            supabase.rest("services", { query: "select=service_id,service_status,service_type,scheduled_date,created_at" }),
            supabase.rest("invoices", { query: "select=invoice_id,total_amount,paid_amount,payment_status,created_at" }),
            supabase.rest("payments", { query: "select=payment_id,amount,payment_status,verified_at,created_at" }),
            supabase.rest("contact_messages", { query: "select=message_id,status" }),
            supabase.rest("attendance", { query: `select=*&attendance_date=gte.${range.startDate}&attendance_date=lte.${todayIst}` }).catch(() => []),
            supabase.rest("leave_requests", { query: "select=leave_id,status" }).catch(() => []),
            supabase.rest("installations", { query: "select=installation_id,current_stage,status,created_at" }).catch(() => []),
            supabase.rest("amc_contracts", { query: "select=amc_id,expiry_date,status" }).catch(() => []),
            supabase.rest("expenses", { query: "select=expense_id,amount,status,expense_date" }).catch(() => []),
            supabase.rest("payroll", { query: `select=payroll_id,pay_month,pay_year,net_pay,payroll_status&pay_year=eq.${istParts.year}` }).catch(() => []),
            supabase.rest("material_requests", { query: "select=request_id,status" }).catch(() => [])
        ]);

        const inRange = (iso) => {
            if (!iso) return true;
            const ds = getIstDateString(new Date(iso));
            return ds >= range.startDate && ds <= range.endDate;
        };

        const todayAtt = (attendanceRows || []).filter((a) => a.attendance_date === todayIst);
        const totalAdmins = (usersRows || []).filter((u) => ["Super Administrator", "Administrator"].includes(u.role)).length;
        const activeEmployees = (employees || []).filter((e) => e.employee_status === "Active").length;
        const activeCustomers = (customers || []).filter((c) => !c.users || c.users.account_status === "Active").length;

        const verifiedPayments = (payments || []).filter((p) => p.payment_status === "Verified");
        const periodRevenue = verifiedPayments
            .filter((p) => inRange(p.verified_at || p.created_at))
            .reduce((sum, p) => sum + Number(p.amount || 0), 0);
        const totalRevenue = verifiedPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
        const outstandingPayments = (invoices || [])
            .filter((i) => ["Unpaid", "Pending", "Overdue"].includes(i.payment_status))
            .reduce((sum, i) => sum + Math.max(0, Number(i.total_amount || 0) - Number(i.paid_amount || 0)), 0);

        const monthlyExpenses = (expensesRows || [])
            .filter((e) => ["Approved", "Reimbursed"].includes(e.status) && e.expense_date >= range.startDate && e.expense_date <= range.endDate)
            .reduce((sum, e) => sum + Number(e.amount || 0), 0);

        const payrollExpenses = (payrollRows || [])
            .filter((p) => p.pay_month === istParts.month && ["Approved", "Locked", "Paid"].includes(p.payroll_status))
            .reduce((sum, p) => sum + Number(p.net_pay || 0), 0);

        const thirtyDaysAhead = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
        const expiringAmc = (amcContracts || []).filter((a) => a.status === "Pending Renewal" || (a.status === "Active" && a.expiry_date <= thirtyDaysAhead)).length;

        const kpis = {
            totalAdmins,
            totalEmployees: (employees || []).filter((e) => e.employee_status !== "Archived").length,
            activeEmployees,
            presentToday: todayAtt.filter((a) => ["Present", "Late", "Overtime", "Work From Home", "Field Duty"].includes(a.attendance_status)).length,
            absentToday: Math.max(0, activeEmployees - todayAtt.length),
            onLeave: todayAtt.filter((a) => a.attendance_status === "On Leave").length,
            checkedIn: todayAtt.filter((a) => a.check_in && !a.check_out).length,
            checkedOut: todayAtt.filter((a) => Boolean(a.check_out)).length,
            pendingLeaveApprovals: (leaveRows || []).filter((l) => l.status === "Pending").length,
            totalCustomers: (customers || []).length,
            activeCustomers,
            totalLifts: (lifts || []).length,
            activeLifts: (lifts || []).filter((l) => l.lift_status === "Active").length,
            ongoingInstallations: (installations || []).filter((i) => i.status === "Active" && i.current_stage >= 5 && i.current_stage < 14).length,
            pendingInstallations: (installations || []).filter((i) => i.status === "Active" && i.current_stage < 5).length,
            activeAmc: (amcContracts || []).filter((a) => a.status === "Active").length,
            expiringAmc,
            pendingComplaints: (complaints || []).filter((c) => !["Resolved", "Closed"].includes(c.complaint_status)).length,
            emergencyComplaints: (complaints || []).filter((c) => c.priority === "Emergency" && !["Resolved", "Closed"].includes(c.complaint_status)).length,
            pendingQuotations: (quotations || []).filter((q) => ["Pending", "Under Review"].includes(q.quotation_status)).length,
            ongoingServices: (services || []).filter((s) => ["Requested", "Scheduled", "In Progress"].includes(s.service_status)).length,
            completedServices: (services || []).filter((s) => s.service_status === "Completed").length,
            monthlyRevenue: periodRevenue,
            totalRevenue,
            outstandingPayments,
            monthlyExpenses,
            payrollExpenses,
            netFinancialSummary: Number((periodRevenue - monthlyExpenses - payrollExpenses).toFixed(2)),
            unreadMessages: (contactMessages || []).filter((m) => m.status === "New").length,
            pendingMaterialRequests: (materialRequests || []).filter((m) => m.status === "Pending").length
        };

        // Build real monthly series for interactive Chart.js dashboard panels
        const monthBuckets = Array.from({ length: 6 }, (_, i) => {
            const d = new Date(Date.UTC(istParts.year, istParts.month - 6 + i, 1));
            const ym = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
            const label = d.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
            const rev = verifiedPayments
                .filter((p) => String(p.verified_at || p.created_at || "").startsWith(ym))
                .reduce((s, p) => s + Number(p.amount || 0), 0);
            const custNew = (customers || []).filter((c) => String(c.created_at || "").startsWith(ym)).length;
            const instDone = (installations || []).filter((x) => String(x.created_at || "").startsWith(ym)).length;
            return { ym, label, revenue: rev, customers: custNew, installations: instDone };
        });

        const deptMap = {};
        for (const emp of employees || []) {
            const dept = emp.department || "General";
            if (!deptMap[dept]) deptMap[dept] = { employees: 0, completedServices: 0 };
            deptMap[dept].employees += 1;
        }
        const resolvedCmpCount = (complaints || []).filter((c) => ["Resolved", "Closed"].includes(c.complaint_status)).length;
        const attRate = activeEmployees > 0 ? Math.min(100, Math.round((kpis.presentToday / activeEmployees) * 100)) : 0;

        return res.status(200).json({
            success: true,
            dateRange: range,
            timezone: "Asia/Kolkata",
            user: req.user,
            kpis,
            charts: {
                monthlySeries: monthBuckets,
                complaintStats: {
                    resolved: resolvedCmpCount,
                    open: (complaints || []).length - resolvedCmpCount
                },
                serviceStats: {
                    completed: kpis.completedServices,
                    ongoing: kpis.ongoingServices
                },
                attendanceTodayPct: attRate,
                departments: Object.entries(deptMap).map(([name, vals]) => ({ name, ...vals })),
                amcMix: {
                    active: kpis.activeAmc,
                    pendingRenewal: (amcContracts || []).filter((a) => a.status === "Pending Renewal").length,
                    expired: (amcContracts || []).filter((a) => a.status === "Expired").length
                }
            },
            recentComplaints: (complaints || []).slice(0, 10),
            pendingEmployees: (employees || []).filter((e) => e.employee_status === "Pending Approval"),
            topEmployees: (employees || []).sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0)).slice(0, 6)
        });
    } catch (err) {
        console.error("adminController.getDashboard error:", err);
        return res.status(err.statusCode || 500).json({
            success: false,
            message: err.message || "Failed to load admin dashboard."
        });
    }
};

// ================= EMPLOYEES =================
exports.listEmployees = async (req, res) => {
    try {
        const employees = await supabase.rest("employees", {
            query: "select=*,users(user_id,full_name,email,phone,account_status,profile_image,last_login)&order=created_at.desc"
        });
        return res.status(200).json({ success: true, employees: employees || [] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.createEmployee = async (req, res) => {
    try {
        const { full_name, email, phone, password, department, designation, joining_date, salary, role } = req.body;
        if (!full_name || !email || !password) {
            return res.status(400).json({ success: false, message: "Full name, email, and password are required." });
        }

        const assignedRole = role === "Administrator" ? "Administrator" : "Employee";
        const normalizedEmail = String(email).trim().toLowerCase();

        // Create Supabase Auth user securely via Admin API
        const authUser = await supabase.supabaseFetch("/auth/v1/admin/users", {
            method: "POST",
            useSecret: true,
            body: {
                email: normalizedEmail,
                password,
                email_confirm: true,
                user_metadata: {
                    full_name: String(full_name).trim(),
                    phone: phone ? String(phone).trim() : null
                }
            }
        });

        // Wait or upsert into public.users with authorized role
        let users = await supabase.rest("users", {
            query: `select=*&email=eq.${encodeURIComponent(normalizedEmail)}&limit=1`
        });

        let appUser = users && users[0];
        if (appUser) {
            const updated = await supabase.rest("users", {
                method: "PATCH",
                query: `user_id=eq.${encodeURIComponent(appUser.user_id)}`,
                body: {
                    auth_user_id: authUser.id,
                    full_name: String(full_name).trim(),
                    phone: phone ? String(phone).trim() : null,
                    role: assignedRole,
                    account_status: "Active"
                }
            });
            appUser = updated && updated[0];
            // Clean up any auto-created customer row if role was elevated to Employee/Administrator
            await supabase.rest("customers", {
                method: "DELETE",
                query: `user_id=eq.${encodeURIComponent(appUser.user_id)}`
            }).catch(() => {});
        } else {
            const inserted = await supabase.rest("users", {
                method: "POST",
                body: {
                    auth_user_id: authUser.id,
                    full_name: String(full_name).trim(),
                    email: normalizedEmail,
                    phone: phone ? String(phone).trim() : null,
                    role: assignedRole,
                    account_status: "Active"
                }
            });
            appUser = inserted && inserted[0];
        }

        let employee = null;
        if (assignedRole === "Employee" && appUser) {
            const empCode = `EMP-${appUser.user_id.replace(/-/g, "").slice(0, 6).toUpperCase()}`;
            const insertedEmp = await supabase.rest("employees", {
                method: "POST",
                body: {
                    user_id: appUser.user_id,
                    employee_code: empCode,
                    department: department || "Field Engineering",
                    designation: designation || "Elevator Technician",
                    joining_date: joining_date || new Date().toISOString().slice(0, 10),
                    salary: salary ? Number(salary) : null,
                    employee_status: "Active"
                }
            });
            employee = insertedEmp && insertedEmp[0];
        }

        await logActivity(req.user.user_id, `Created ${assignedRole}`, "users", appUser && appUser.user_id, { email: normalizedEmail });

        const siteUrl = getPublicSiteUrl(req, { required: false }) || "";
        const templateName = assignedRole === "Administrator" ? "admin-invitation" : "employee-invitation";
        await sendTemplatedEmail({
            to: normalizedEmail,
            subject: assignedRole === "Administrator"
                ? "LAVISH Enterprise Control — Administrator Access Granted"
                : "LAVISH Engineering Portal — Account Provisioned",
            template: templateName,
            vars: {
                SITE_URL: siteUrl,
                FULL_NAME: String(full_name).trim(),
                EMAIL: normalizedEmail,
                ROLE: assignedRole,
                EMPLOYEE_CODE: (employee && employee.employee_code) || "STAFF",
                DEPARTMENT: department || "Field Engineering",
                DESIGNATION: designation || "Elevator Technician",
                LOGIN_URL: siteUrl ? `${siteUrl}/pages/login.html` : "/pages/login.html",
                RESET_URL: siteUrl ? `${siteUrl}/pages/forgot.html` : "/pages/forgot.html"
            }
        }).catch(() => {});

        return res.status(201).json({
            success: true,
            message: `${assignedRole} created successfully.`,
            user: appUser,
            employee
        });
    } catch (err) {
        console.error("createEmployee error:", err);
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.updateEmployee = async (req, res) => {
    try {
        const { id } = req.params;
        const { department, designation, salary, employee_status, full_name, phone, account_status } = req.body;
        const empPatch = {};
        if (department !== undefined) empPatch.department = department;
        if (designation !== undefined) empPatch.designation = designation;
        if (salary !== undefined) empPatch.salary = salary === "" ? null : Number(salary);
        if (employee_status !== undefined) empPatch.employee_status = employee_status;

        const updated = await supabase.rest("employees", {
            method: "PATCH",
            query: `employee_id=eq.${encodeURIComponent(id)}`,
            body: empPatch
        });
        const emp = updated && updated[0];
        if (emp && (full_name !== undefined || phone !== undefined || account_status !== undefined)) {
            const userPatch = {};
            if (full_name !== undefined) userPatch.full_name = full_name;
            if (phone !== undefined) userPatch.phone = phone;
            if (account_status !== undefined) userPatch.account_status = account_status;
            await supabase.rest("users", {
                method: "PATCH",
                query: `user_id=eq.${encodeURIComponent(emp.user_id)}`,
                body: userPatch
            });
        }
        await logActivity(req.user.user_id, "Updated Employee", "employees", id, empPatch);
        return res.status(200).json({ success: true, employee: emp });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.deleteEmployee = async (req, res) => {
    try {
        const { id } = req.params;
        const rows = await supabase.rest("employees", { query: `select=user_id&employee_id=eq.${encodeURIComponent(id)}&limit=1` });
        await supabase.rest("employees", { method: "DELETE", query: `employee_id=eq.${encodeURIComponent(id)}` });
        if (rows && rows[0]) {
            await supabase.rest("users", {
                method: "PATCH",
                query: `user_id=eq.${encodeURIComponent(rows[0].user_id)}`,
                body: { account_status: "Inactive" }
            });
        }
        await logActivity(req.user.user_id, "Deactivated Employee", "employees", id);
        return res.status(200).json({ success: true, message: "Employee removed." });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

// ================= CUSTOMERS =================
exports.listCustomers = async (req, res) => {
    try {
        const customers = await supabase.rest("customers", {
            query: "select=*,users(user_id,full_name,email,phone,account_status,last_login)&order=created_at.desc"
        });
        return res.status(200).json({ success: true, customers: customers || [] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.createCustomer = async (req, res) => {
    try {
        const { full_name, email, phone, password, company_name, building_name, gst_number, address, city, state, pincode, customer_type, amc_plan, amc_status } = req.body;
        if (!full_name || !email || !password) {
            return res.status(400).json({ success: false, message: "Full name, email, and password are required." });
        }
        const normalizedEmail = String(email).trim().toLowerCase();
        const authUser = await supabase.supabaseFetch("/auth/v1/admin/users", {
            method: "POST",
            useSecret: true,
            body: {
                email: normalizedEmail,
                password,
                email_confirm: true,
                user_metadata: { full_name, phone }
            }
        });
        let users = await supabase.rest("users", { query: `select=*&email=eq.${encodeURIComponent(normalizedEmail)}&limit=1` });
        let appUser = users && users[0];
        if (!appUser) {
            const ins = await supabase.rest("users", {
                method: "POST",
                body: { auth_user_id: authUser.id, full_name, email: normalizedEmail, phone, role: "Customer", account_status: "Active" }
            });
            appUser = ins && ins[0];
        }
        let customers = await supabase.rest("customers", { query: `select=*&user_id=eq.${encodeURIComponent(appUser.user_id)}&limit=1` });
        const custPatch = {
            company_name: company_name || null,
            building_name: building_name || null,
            contact_person: full_name,
            gst_number: gst_number || null,
            address: address || null,
            city: city || null,
            state: state || null,
            pincode: pincode || null,
            customer_type: customer_type || "Residential",
            amc_plan: amc_plan || "None",
            amc_status: amc_status || "None"
        };
        let customer;
        if (customers && customers[0]) {
            const upd = await supabase.rest("customers", {
                method: "PATCH",
                query: `customer_id=eq.${encodeURIComponent(customers[0].customer_id)}`,
                body: custPatch
            });
            customer = upd && upd[0];
        } else {
            let custCode = `LAV-CUST-${appUser.user_id.replace(/-/g, "").slice(0, 6).toUpperCase()}`;
            try {
                const rpcCode = await supabase.supabaseFetch("/rest/v1/rpc/erp_next_formatted_code", {
                    method: "POST",
                    useSecret: true,
                    body: { p_seq_name: "seq_lavish_customer_code", p_prefix: "LAV-CUST-" }
                });
                if (typeof rpcCode === "string" && rpcCode.startsWith("LAV-CUST-")) custCode = rpcCode;
            } catch {}
            const insC = await supabase.rest("customers", {
                method: "POST",
                body: { user_id: appUser.user_id, customer_code: custCode, ...custPatch }
            });
            customer = insC && insC[0];
        }
        await logActivity(req.user.user_id, "Created Customer", "customers", customer && customer.customer_id);
        return res.status(201).json({ success: true, customer });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.updateCustomer = async (req, res) => {
    try {
        const { id } = req.params;
        const allowed = ["company_name", "building_name", "contact_person", "gst_number", "address", "city", "state", "pincode", "installation_address", "customer_type", "amc_plan", "amc_status", "amc_expiry"];
        const patch = {};
        for (const k of allowed) {
            if (req.body[k] !== undefined) patch[k] = req.body[k];
        }
        const updated = await supabase.rest("customers", {
            method: "PATCH",
            query: `customer_id=eq.${encodeURIComponent(id)}`,
            body: patch
        });
        await logActivity(req.user.user_id, "Updated Customer", "customers", id, patch);
        return res.status(200).json({ success: true, customer: updated && updated[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.deleteCustomer = async (req, res) => {
    try {
        const { id } = req.params;
        await supabase.rest("customers", { method: "DELETE", query: `customer_id=eq.${encodeURIComponent(id)}` });
        await logActivity(req.user.user_id, "Deleted Customer", "customers", id);
        return res.status(200).json({ success: true, message: "Customer deleted." });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

// ================= LIFTS =================
exports.listLifts = async (req, res) => {
    try {
        const lifts = await supabase.rest("lifts", {
            query: "select=*,customers(customer_code,building_name,users(full_name,email)),employees(employee_code,users(full_name))&order=created_at.desc"
        });
        return res.status(200).json({ success: true, lifts: lifts || [] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.createLift = async (req, res) => {
    try {
        const inserted = await supabase.rest("lifts", { method: "POST", body: req.body });
        await logActivity(req.user.user_id, "Added Lift", "lifts", inserted && inserted[0] && inserted[0].lift_id);
        return res.status(201).json({ success: true, lift: inserted && inserted[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.updateLift = async (req, res) => {
    try {
        const { id } = req.params;
        const updated = await supabase.rest("lifts", { method: "PATCH", query: `lift_id=eq.${encodeURIComponent(id)}`, body: req.body });
        await logActivity(req.user.user_id, "Updated Lift", "lifts", id);
        return res.status(200).json({ success: true, lift: updated && updated[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.deleteLift = async (req, res) => {
    try {
        const { id } = req.params;
        await supabase.rest("lifts", { method: "DELETE", query: `lift_id=eq.${encodeURIComponent(id)}` });
        return res.status(200).json({ success: true, message: "Lift deleted." });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

// ================= LIFT MODELS =================
exports.listModels = async (req, res) => {
    try {
        const models = await supabase.rest("lift_models", { query: "select=*&order=sort_order.asc,created_at.asc" });
        return res.status(200).json({ success: true, models: models || [] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.createModel = async (req, res) => {
    try {
        const payload = { ...req.body };
        if (payload.base_price === "") payload.base_price = null;
        const inserted = await supabase.rest("lift_models", { method: "POST", body: payload });
        return res.status(201).json({ success: true, model: inserted && inserted[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.updateModel = async (req, res) => {
    try {
        const { id } = req.params;
        const payload = { ...req.body };
        if (payload.base_price === "") payload.base_price = null;
        const updated = await supabase.rest("lift_models", { method: "PATCH", query: `model_id=eq.${encodeURIComponent(id)}`, body: payload });
        return res.status(200).json({ success: true, model: updated && updated[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.deleteModel = async (req, res) => {
    try {
        const { id } = req.params;
        await supabase.rest("lift_models", { method: "DELETE", query: `model_id=eq.${encodeURIComponent(id)}` });
        return res.status(200).json({ success: true, message: "Model deleted." });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

// ================= QUOTATIONS =================
exports.listQuotations = async (req, res) => {
    try {
        const quotations = await supabase.rest("quotation_requests", {
            query: "select=*,lift_models(model_name,category),customers(customer_code,building_name,users(full_name,email,phone)),employees(employee_code,users(full_name))&order=created_at.desc"
        });
        return res.status(200).json({ success: true, quotations: quotations || [] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.updateQuotation = async (req, res) => {
    try {
        const { id } = req.params;
        const { quotation_status, quoted_amount, assigned_employee, admin_notes } = req.body;
        const patch = {};
        if (quotation_status !== undefined) patch.quotation_status = quotation_status;
        if (quoted_amount !== undefined) patch.quoted_amount = quoted_amount === "" ? null : Number(quoted_amount);
        if (assigned_employee !== undefined) patch.assigned_employee = assigned_employee || null;
        if (admin_notes !== undefined) patch.admin_notes = admin_notes;

        const updated = await supabase.rest("quotation_requests", {
            method: "PATCH",
            query: `quotation_id=eq.${encodeURIComponent(id)}`,
            body: patch
        });
        const quote = updated && updated[0];
        if (quote && quote.requester_email && quotation_status) {
            const siteUrl = getPublicSiteUrl(req, { required: false }) || "";
            const fullName = (quote.requester_name) || "Valued Customer";
            await sendTemplatedEmail({
                to: quote.requester_email,
                subject: `LAVISH Quotation ${quote.quotation_number || ""} — ${quotation_status}`,
                template: "quotation-generated",
                vars: {
                    SITE_URL: siteUrl,
                    FULL_NAME: fullName,
                    QUOTATION_NUMBER: quote.quotation_number || id,
                    STATUS: quotation_status + (quote.quoted_amount ? ` (INR ${Number(quote.quoted_amount).toLocaleString("en-IN")})` : ""),
                    PORTAL_URL: siteUrl ? `${siteUrl}/pages/user/user-dashboard.html#quotations` : "/pages/user/user-dashboard.html#quotations"
                }
            }).catch(() => {});
        }
        await logActivity(req.user.user_id, "Updated Quotation", "quotation_requests", id, patch);
        return res.status(200).json({ success: true, quotation: quote });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

// ================= COMPLAINTS =================
exports.listComplaints = async (req, res) => {
    try {
        const complaints = await supabase.rest("complaints", {
            query: "select=*,customers(customer_code,building_name,users(full_name,email,phone)),lifts(lift_name,lift_model),employees(employee_code,users(full_name))&order=created_at.desc"
        });
        return res.status(200).json({ success: true, complaints: complaints || [] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.updateComplaint = async (req, res) => {
    try {
        const { id } = req.params;
        const { complaint_status, assigned_employee, priority, resolution_notes } = req.body;
        const patch = {};
        if (complaint_status !== undefined) {
            patch.complaint_status = complaint_status;
            if (["Resolved", "Closed"].includes(complaint_status)) patch.resolved_at = new Date().toISOString();
        }
        if (assigned_employee !== undefined) patch.assigned_employee = assigned_employee || null;
        if (priority !== undefined) patch.priority = priority;
        if (resolution_notes !== undefined) patch.resolution_notes = resolution_notes;

        const updated = await supabase.rest("complaints", {
            method: "PATCH",
            query: `complaint_id=eq.${encodeURIComponent(id)}`,
            body: patch
        });
        const comp = updated && updated[0];

        if (comp && assigned_employee) {
            const siteUrl = getPublicSiteUrl(req, { required: false }) || "";
            const [empRows, custRows] = await Promise.all([
                supabase.rest("employees", { query: `select=employee_code,users(user_id,full_name,email)&employee_id=eq.${encodeURIComponent(assigned_employee)}&limit=1` }).catch(() => []),
                comp.customer_id
                    ? supabase.rest("customers", { query: `select=user_id,building_name,users(full_name,email)&customer_id=eq.${encodeURIComponent(comp.customer_id)}&limit=1` }).catch(() => [])
                    : Promise.resolve([])
            ]);
            const emp = empRows && empRows[0];
            const cust = custRows && custRows[0];
            const ticketRef = comp.complaint_number || id;

            if (emp && emp.users && emp.users.email) {
                await sendTemplatedEmail({
                    to: emp.users.email,
                    subject: `LAVISH Dispatch: Ticket ${ticketRef} Assigned to You`,
                    template: "task-assignment",
                    vars: {
                        SITE_URL: siteUrl,
                        FULL_NAME: emp.users.full_name,
                        TASK_REF: ticketRef,
                        TASK_SUMMARY: `${comp.complaint_title || "Service Complaint"} (${comp.priority || "Normal"}) at ${(cust && cust.building_name) || "Customer Site"}`,
                        PORTAL_URL: siteUrl ? `${siteUrl}/pages/employee/employee-dashboard.html#services` : "/pages/employee/employee-dashboard.html#services"
                    }
                }).catch(() => {});
            }

            if (cust && cust.users && cust.users.email) {
                await sendTemplatedEmail({
                    to: cust.users.email,
                    subject: `LAVISH Service Update: Engineer Assigned (${ticketRef})`,
                    template: "technician-assigned",
                    vars: {
                        SITE_URL: siteUrl,
                        FULL_NAME: cust.users.full_name,
                        TECHNICIAN_NAME: (emp && emp.users && emp.users.full_name) || "LAVISH Field Specialist",
                        TICKET_REF: ticketRef,
                        PORTAL_URL: siteUrl ? `${siteUrl}/pages/user/user-dashboard.html#complaints` : "/pages/user/user-dashboard.html#complaints"
                    }
                }).catch(() => {});
            }
        }

        await logActivity(req.user.user_id, "Updated Complaint", "complaints", id, patch);
        return res.status(200).json({ success: true, complaint: comp });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

// ================= SERVICES =================
exports.listServices = async (req, res) => {
    try {
        const services = await supabase.rest("services", {
            query: "select=*,customers(customer_code,building_name,users(full_name,email)),lifts(lift_name,lift_model),employees(employee_code,users(full_name))&order=created_at.desc"
        });
        return res.status(200).json({ success: true, services: services || [] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.createService = async (req, res) => {
    try {
        const inserted = await supabase.rest("services", { method: "POST", body: req.body });
        await logActivity(req.user.user_id, "Scheduled Service", "services", inserted && inserted[0] && inserted[0].service_id);
        return res.status(201).json({ success: true, service: inserted && inserted[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.updateService = async (req, res) => {
    try {
        const { id } = req.params;
        const patch = { ...req.body };
        if (patch.service_status === "Completed" && !patch.completed_date) {
            patch.completed_date = new Date().toISOString();
        }
        const updated = await supabase.rest("services", {
            method: "PATCH",
            query: `service_id=eq.${encodeURIComponent(id)}`,
            body: patch
        });
        await logActivity(req.user.user_id, "Updated Service", "services", id, patch);
        return res.status(200).json({ success: true, service: updated && updated[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

// ================= ATTENDANCE =================
exports.listAttendance = async (req, res) => {
    try {
        const attendance = await supabase.rest("attendance", {
            query: "select=*,employees(employee_code,department,designation,users(full_name,email))&order=attendance_date.desc,check_in.desc"
        });
        return res.status(200).json({ success: true, attendance: attendance || [] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

// ================= INVOICES & PAYMENTS =================
exports.listInvoices = async (req, res) => {
    try {
        const [invoices, items] = await Promise.all([
            supabase.rest("invoices", {
                query: "select=*,customers(customer_code,building_name,gst_number,users(full_name,email)),lifts(lift_name)&order=created_at.desc"
            }),
            supabase.rest("invoice_items", { query: "select=*" }).catch(() => [])
        ]);
        const enriched = (invoices || []).map((inv) => ({
            ...inv,
            items: (items || []).filter((it) => it.invoice_id === inv.invoice_id)
        }));
        return res.status(200).json({ success: true, invoices: enriched });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.createInvoice = async (req, res) => {
    try {
        const { customer_id, lift_id, invoice_type, description, amount, tax_amount, discount_amount, gst_rate, due_date, items } = req.body;
        if (!customer_id || !due_date || (amount === undefined && (!Array.isArray(items) || !items.length))) {
            return res.status(400).json({ success: false, message: "Customer, itemized amount, and due date are required." });
        }

        let amt = Number(amount || 0);
        let tax = Number(tax_amount || 0);
        const discount = Number(discount_amount || 0);
        const rate = Number(gst_rate ?? 18);

        if (Array.isArray(items) && items.length) {
            amt = items.reduce((s, it) => s + (Number(it.quantity || 1) * Number(it.unit_price || 0)), 0);
            if (tax_amount === undefined || tax_amount === "") {
                tax = Number(((Math.max(0, amt - discount) * rate) / 100).toFixed(2));
            }
        }
        const total = Math.max(0, Number((amt - discount + tax).toFixed(2)));
        let invoice_number = `LAV-INV-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
        try {
            const rpcInv = await supabase.supabaseFetch("/rest/v1/rpc/erp_next_formatted_code", {
                method: "POST",
                useSecret: true,
                body: { p_seq_name: "seq_lavish_inv_code", p_prefix: "LAV-INV-" }
            });
            if (typeof rpcInv === "string" && rpcInv.startsWith("LAV-INV-")) invoice_number = rpcInv;
        } catch {}

        const inserted = await supabase.rest("invoices", {
            method: "POST",
            body: {
                customer_id,
                lift_id: lift_id || null,
                invoice_number,
                invoice_type: invoice_type || "Service",
                description: description || "",
                amount: amt,
                tax_amount: tax,
                discount_amount: discount,
                gst_rate: rate,
                total_amount: total,
                due_date,
                payment_status: "Unpaid"
            }
        });
        const inv = inserted && inserted[0];
        if (inv && Array.isArray(items) && items.length) {
            for (const it of items) {
                const qty = Number(it.quantity || 1);
                const price = Number(it.unit_price || 0);
                await supabase.rest("invoice_items", {
                    method: "POST",
                    body: {
                        invoice_id: inv.invoice_id,
                        title: String(it.title || "Item").trim(),
                        quantity: qty,
                        unit_price: price,
                        tax_rate: Number(it.tax_rate ?? rate),
                        line_total: Number((qty * price).toFixed(2))
                    }
                }).catch(() => {});
            }
        }

        const custRows = await supabase.rest("customers", {
            query: `select=customer_code,users(full_name,email)&customer_id=eq.${encodeURIComponent(customer_id)}&limit=1`
        }).catch(() => []);
        const custUser = custRows && custRows[0] && custRows[0].users;
        if (custUser && custUser.email) {
            const siteUrl = getPublicSiteUrl(req, { required: false }) || "";
            await sendTemplatedEmail({
                to: custUser.email,
                subject: `LAVISH Invoice ${invoice_number} Generated`,
                template: "invoice-generated",
                vars: {
                    SITE_URL: siteUrl,
                    FULL_NAME: custUser.full_name || "Customer",
                    INVOICE_NUMBER: invoice_number,
                    AMOUNT: new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(total),
                    DUE_DATE: due_date,
                    PORTAL_URL: siteUrl ? `${siteUrl}/pages/user/user-dashboard.html#invoices` : "/pages/user/user-dashboard.html#invoices"
                }
            }).catch(() => {});
        }

        await logActivity(req.user.user_id, "Created Invoice", "invoices", invoice_number, { total, discount });
        return res.status(201).json({ success: true, invoice: inv });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.updateInvoice = async (req, res) => {
    try {
        const { id } = req.params;
        const updated = await supabase.rest("invoices", {
            method: "PATCH",
            query: `invoice_id=eq.${encodeURIComponent(id)}`,
            body: req.body
        });
        return res.status(200).json({ success: true, invoice: updated && updated[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

// ================= REPORTS & ANALYTICS =================
exports.getReports = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;
        const inRange = (iso) => {
            if (!iso) return false;
            const d = new Date(iso);
            if (startDate && d < new Date(startDate)) return false;
            if (endDate && d > new Date(`${endDate}T23:59:59Z`)) return false;
            return true;
        };

        const [customers, employees, lifts, services, complaints, invoices, payments, quotations] = await Promise.all([
            supabase.rest("customers", { query: "select=customer_id,customer_type,amc_status,created_at" }),
            supabase.rest("employees", { query: "select=employee_id,employee_code,department,employee_status,rating,users(full_name)" }),
            supabase.rest("lifts", { query: "select=lift_id,lift_type,lift_status,installation_date,created_at" }),
            supabase.rest("services", { query: "select=service_id,employee_id,service_type,service_status,created_at" }),
            supabase.rest("complaints", { query: "select=complaint_id,assigned_employee,priority,complaint_status,created_at,resolved_at" }),
            supabase.rest("invoices", { query: "select=invoice_id,invoice_number,invoice_type,total_amount,payment_status,due_date,created_at" }),
            supabase.rest("payments", { query: "select=payment_id,amount,payment_method,payment_status,verified_at,created_at" }),
            supabase.rest("quotation_requests", { query: "select=quotation_id,quotation_status,quoted_amount,created_at" })
        ]);

        const fCustomers = (customers || []).filter(r => inRange(r.created_at));
        const fLifts = (lifts || []).filter(r => inRange(r.created_at));
        const fServices = (services || []).filter(r => inRange(r.created_at));
        const fComplaints = (complaints || []).filter(r => inRange(r.created_at));
        const fInvoices = (invoices || []).filter(r => inRange(r.created_at));
        const fPayments = (payments || []).filter(r => inRange(r.created_at));
        const fQuotations = (quotations || []).filter(r => inRange(r.created_at));

        const verifiedPayments = fPayments.filter(p => p.payment_status === "Verified");
        const revenueTotal = verifiedPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
        const outstandingInvoices = fInvoices.filter(i => ["Unpaid", "Pending", "Overdue"].includes(i.payment_status));
        const outstandingAmount = outstandingInvoices.reduce((s, i) => s + Number(i.total_amount || 0), 0);

        const employeePerformance = (employees || []).map(emp => {
            const empServices = fServices.filter(s => s.employee_id === emp.employee_id);
            const empComplaints = fComplaints.filter(c => c.assigned_employee === emp.employee_id);
            const completedServices = empServices.filter(s => s.service_status === "Completed").length;
            const resolvedComplaints = empComplaints.filter(c => ["Resolved", "Closed"].includes(c.complaint_status)).length;
            return {
                employee_id: emp.employee_id,
                employee_code: emp.employee_code,
                name: emp.users ? emp.users.full_name : emp.employee_code,
                department: emp.department,
                rating: emp.rating,
                totalServices: empServices.length,
                completedServices,
                totalComplaints: empComplaints.length,
                resolvedComplaints
            };
        });

        const convertedQuotes = fQuotations.filter(q => ["Approved", "Converted"].includes(q.quotation_status)).length;

        return res.status(200).json({
            success: true,
            filters: { startDate: startDate || null, endDate: endDate || null },
            summary: {
                customerGrowthCount: fCustomers.length,
                liftInstallationsCount: fLifts.length,
                totalServices: fServices.length,
                completedServices: fServices.filter(s => s.service_status === "Completed").length,
                totalComplaints: fComplaints.length,
                resolvedComplaints: fComplaints.filter(c => ["Resolved", "Closed"].includes(c.complaint_status)).length,
                revenueTotal,
                outstandingCount: outstandingInvoices.length,
                outstandingAmount,
                verifiedPaymentsCount: verifiedPayments.length,
                totalQuotations: fQuotations.length,
                convertedQuotations: convertedQuotes,
                quotationConversionRate: fQuotations.length ? Number(((convertedQuotes / fQuotations.length) * 100).toFixed(1)) : 0
            },
            employeePerformance,
            outstandingInvoices,
            verifiedPayments,
            liftInstallations: fLifts,
            serviceHistory: fServices,
            complaints: fComplaints
        });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

// ================= CONTACT MESSAGES, SETTINGS, LOGS =================
exports.listContactMessages = async (req, res) => {
    try {
        const messages = await supabase.rest("contact_messages", { query: "select=*&order=created_at.desc" });
        return res.status(200).json({ success: true, messages: messages || [] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.updateContactMessage = async (req, res) => {
    try {
        const { id } = req.params;
        const updated = await supabase.rest("contact_messages", {
            method: "PATCH",
            query: `message_id=eq.${encodeURIComponent(id)}`,
            body: { status: req.body.status }
        });
        return res.status(200).json({ success: true, message: updated && updated[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.getSettings = async (req, res) => {
    try {
        const rows = await supabase.rest("company_settings", { query: "select=*&limit=1" });
        return res.status(200).json({ success: true, settings: (rows && rows[0]) || null });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.updateSettings = async (req, res) => {
    try {
        const rows = await supabase.rest("company_settings", { query: "select=setting_id&limit=1" });
        let saved;
        if (rows && rows[0]) {
            const upd = await supabase.rest("company_settings", {
                method: "PATCH",
                query: `setting_id=eq.${encodeURIComponent(rows[0].setting_id)}`,
                body: req.body
            });
            saved = upd && upd[0];
        } else {
            const ins = await supabase.rest("company_settings", { method: "POST", body: req.body });
            saved = ins && ins[0];
        }
        await logActivity(req.user.user_id, "Updated Company Settings", "company_settings", saved && saved.setting_id);
        return res.status(200).json({ success: true, settings: saved });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.listActivityLogs = async (req, res) => {
    try {
        const logs = await supabase.rest("activity_logs", {
            query: "select=*,users(full_name,email,role)&order=created_at.desc&limit=150"
        });
        return res.status(200).json({ success: true, logs: logs || [] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.listSupportMessagesAdmin = async (req, res) => {
    try {
        const messages = await supabase.rest("support_messages", {
            query: "select=*,users(full_name,role),customers(customer_code,building_name,users(full_name,email))&order=created_at.asc&limit=300"
        });
        return res.status(200).json({ success: true, messages: messages || [] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.replySupportMessageAdmin = async (req, res) => {
    try {
        const { customer_id, message } = req.body;
        if (!customer_id || !message) return res.status(400).json({ success: false, message: "Customer and reply text are required." });
        const inserted = await supabase.rest("support_messages", {
            method: "POST",
            body: {
                customer_id,
                sender_id: req.user.user_id,
                sender_role: req.user.role === "Super Administrator" ? "Administrator" : req.user.role,
                message: String(message).trim()
            }
        });
        return res.status(201).json({ success: true, message: inserted && inserted[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};
