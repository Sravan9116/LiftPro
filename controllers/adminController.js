const supabase = require("../config/supabase");
const { sendEmail, sendTemplatedEmail } = require("../config/email");
const { getPublicSiteUrl } = require("../config/publicSite");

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

exports.getDashboard = async (req, res) => {
    try {
        const [
            customers,
            employees,
            lifts,
            complaints,
            quotations,
            services,
            invoices,
            payments,
            contactMessages
        ] = await Promise.all([
            supabase.rest("customers", { query: "select=customer_id,amc_status,building_name,created_at" }),
            supabase.rest("employees", { query: "select=*,users(full_name,email,phone,profile_image,account_status)" }),
            supabase.rest("lifts", { query: "select=lift_id,lift_status,lift_type,created_at" }),
            supabase.rest("complaints", { query: "select=*,customers(building_name,users(full_name)),lifts(lift_name)" }),
            supabase.rest("quotation_requests", { query: "select=quotation_id,quotation_status,quoted_amount,created_at" }),
            supabase.rest("services", { query: "select=service_id,service_status,service_type,scheduled_date" }),
            supabase.rest("invoices", { query: "select=invoice_id,total_amount,payment_status,created_at" }),
            supabase.rest("payments", { query: "select=payment_id,amount,payment_status,verified_at,created_at" }),
            supabase.rest("contact_messages", { query: "select=message_id,status" })
        ]);

        const now = new Date();
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        const monthlyRevenue = (payments || [])
            .filter(p => p.payment_status === "Verified" && new Date(p.verified_at || p.created_at) >= monthStart)
            .reduce((sum, p) => sum + Number(p.amount || 0), 0);

        const totalRevenue = (payments || [])
            .filter(p => p.payment_status === "Verified")
            .reduce((sum, p) => sum + Number(p.amount || 0), 0);

        const kpis = {
            totalCustomers: (customers || []).length,
            totalEmployees: (employees || []).length,
            totalLifts: (lifts || []).length,
            activeLifts: (lifts || []).filter(l => l.lift_status === "Active").length,
            pendingComplaints: (complaints || []).filter(c => ["Pending", "Assigned", "In Progress"].includes(c.complaint_status)).length,
            pendingQuotations: (quotations || []).filter(q => ["Pending", "Under Review"].includes(q.quotation_status)).length,
            ongoingServices: (services || []).filter(s => ["Requested", "Scheduled", "In Progress"].includes(s.service_status)).length,
            monthlyRevenue,
            totalRevenue,
            unreadMessages: (contactMessages || []).filter(m => m.status === "New").length
        };

        return res.status(200).json({
            success: true,
            user: req.user,
            kpis,
            recentComplaints: (complaints || []).slice(0, 10),
            pendingEmployees: (employees || []).filter(e => e.employee_status === "Pending Approval"),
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
            const custCode = `CUST-${appUser.user_id.replace(/-/g, "").slice(0, 6).toUpperCase()}`;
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
            await sendEmail({
                to: quote.requester_email,
                subject: `LAVISH Quotation ${quote.quotation_number || ""} — ${quotation_status}`,
                html: `<p>Your quotation status is now <strong>${quotation_status}</strong>.${quote.quoted_amount ? ` Quoted Amount: INR ${quote.quoted_amount}` : ""}</p>`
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
        await logActivity(req.user.user_id, "Updated Complaint", "complaints", id, patch);
        return res.status(200).json({ success: true, complaint: updated && updated[0] });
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
        const invoices = await supabase.rest("invoices", {
            query: "select=*,customers(customer_code,building_name,users(full_name,email)),lifts(lift_name)&order=created_at.desc"
        });
        return res.status(200).json({ success: true, invoices: invoices || [] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.createInvoice = async (req, res) => {
    try {
        const { customer_id, lift_id, invoice_type, description, amount, tax_amount, due_date } = req.body;
        if (!customer_id || amount === undefined || !due_date) {
            return res.status(400).json({ success: false, message: "Customer, amount, and due date are required." });
        }
        const amt = Number(amount);
        const tax = Number(tax_amount || 0);
        const total = amt + tax;
        const invoice_number = `INV-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;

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
                total_amount: total,
                due_date,
                payment_status: "Unpaid"
            }
        });
        await logActivity(req.user.user_id, "Created Invoice", "invoices", invoice_number, { total });
        return res.status(201).json({ success: true, invoice: inserted && inserted[0] });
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
            query: "select=*,users(full_name,email,role)&order=created_at.desc&limit=100"
        });
        return res.status(200).json({ success: true, logs: logs || [] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};
