const supabase = require("../config/supabase");
const { sendTemplatedEmail } = require("../config/email");
const { getPublicSiteUrl } = require("../config/publicSite");
const { getIstDateString } = require("../utils/istTime");

const INSTALLATION_STAGES = [
    { stage: 1, name: "Customer enquiry" },
    { stage: 2, name: "Site inspection" },
    { stage: 3, name: "Quotation submitted" },
    { stage: 4, name: "Quotation approved" },
    { stage: 5, name: "Design finalized" },
    { stage: 6, name: "Manufacturing" },
    { stage: 7, name: "Material dispatch" },
    { stage: 8, name: "Site preparation" },
    { stage: 9, name: "Mechanical installation" },
    { stage: 10, name: "Electrical installation" },
    { stage: 11, name: "Testing and commissioning" },
    { stage: 12, name: "Authorized safety inspection" },
    { stage: 13, name: "Customer handover" },
    { stage: 14, name: "Maintenance activation" }
];

async function logActivity(actorId, action, entityType, entityId, details = {}) {
    await supabase.rest("activity_logs", {
        method: "POST",
        body: { actor_id: actorId, action, entity_type: entityType, entity_id: entityId ? String(entityId) : null, details }
    }).catch(() => {});
}

// ================= INSTALLATIONS & 14-STAGE PROGRESS =================
exports.listInstallations = async (req, res) => {
    try {
        let query = "select=*,lifts(lift_code,lift_name,lift_model,floors,safety_certified,inspection_certificate_url),customers(customer_code,building_name,installation_address,users(full_name,email,phone,user_id)),employees(employee_code,designation,users(full_name))&order=updated_at.desc";
        if (req.user.role === "Customer" && req.customer) {
            query += `&customer_id=eq.${encodeURIComponent(req.customer.customer_id)}`;
        } else if (req.user.role === "Employee" && req.employee) {
            query += `&lead_engineer_id=eq.${encodeURIComponent(req.employee.employee_id)}`;
        }
        const installations = await supabase.rest("installations", { query });
        const progressRows = await supabase.rest("installation_progress", {
            query: "select=*,users(full_name)&order=created_at.desc&limit=300"
        }).catch(() => []);

        const withTimeline = (installations || []).map((inst) => ({
            ...inst,
            timeline: (progressRows || []).filter((p) => p.installation_id === inst.installation_id)
        }));

        return res.status(200).json({ success: true, stages: INSTALLATION_STAGES, installations: withTimeline });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.createInstallation = async (req, res) => {
    try {
        const { lift_id, customer_id, lead_engineer_id, target_handover, current_stage = 1 } = req.body;
        if (!lift_id || !customer_id) {
            return res.status(400).json({ success: false, message: "Lift and customer are required." });
        }
        const stageNum = Math.min(11, Math.max(1, Number(current_stage || 1)));
        const stageObj = INSTALLATION_STAGES.find((s) => s.stage === stageNum) || INSTALLATION_STAGES[0];

        const inserted = await supabase.rest("installations", {
            method: "POST",
            body: {
                lift_id,
                customer_id,
                lead_engineer_id: lead_engineer_id || null,
                current_stage: stageNum,
                stage_name: stageObj.name,
                progress_pct: Math.round((stageNum / 14) * 100),
                target_handover: target_handover || null,
                status: "Active"
            }
        });
        const inst = inserted && inserted[0];
        if (inst) {
            await supabase.rest("installation_progress", {
                method: "POST",
                body: {
                    installation_id: inst.installation_id,
                    stage_number: stageNum,
                    stage_name: stageObj.name,
                    notes: req.body.notes || "Installation project initialized.",
                    updated_by: req.user.user_id
                }
            }).catch(() => {});
        }
        await logActivity(req.user.user_id, "Created Installation Project", "installations", inst && inst.installation_id);
        return res.status(201).json({ success: true, installation: inst });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.updateInstallationStage = async (req, res) => {
    try {
        const { id } = req.params;
        const { stage_number, notes, photo_url, document_url, safety_inspection_doc, lead_engineer_id } = req.body;

        const existingRows = await supabase.rest("installations", {
            query: `select=*,customers(user_id,users(full_name,email))&installation_id=eq.${encodeURIComponent(id)}&limit=1`
        });
        const inst = existingRows && existingRows[0];
        if (!inst) return res.status(404).json({ success: false, message: "Installation record not found." });

        if (req.user.role === "Employee" && req.employee && inst.lead_engineer_id !== req.employee.employee_id) {
            return res.status(403).json({ success: false, message: "Only the assigned lead engineer or administration can update this installation." });
        }

        const nextStage = Number(stage_number || inst.current_stage);
        const stageObj = INSTALLATION_STAGES.find((s) => s.stage === nextStage);
        if (!stageObj) return res.status(400).json({ success: false, message: "Stage must be between 1 and 14." });

        const effectiveSafetyDoc = safety_inspection_doc || document_url || inst.safety_inspection_doc;

        // Enforce strict safety rule: Never mark stage >= 12 / safety certified without verified inspection records
        if (nextStage >= 12 && !effectiveSafetyDoc) {
            return res.status(400).json({
                success: false,
                code: "SAFETY_CERTIFICATE_REQUIRED",
                message: "Cannot advance to Authorized Safety Inspection (Stage 12+) without attaching an authorized inspection certificate document."
            });
        }

        const patch = {
            current_stage: nextStage,
            stage_name: stageObj.name,
            progress_pct: Math.round((nextStage / 14) * 100),
            status: nextStage === 14 ? "Completed" : "Active"
        };
        if (lead_engineer_id !== undefined && ["Super Administrator", "Administrator"].includes(req.user.role)) {
            patch.lead_engineer_id = lead_engineer_id || null;
        }
        if (effectiveSafetyDoc && nextStage >= 12) {
            patch.safety_inspection_doc = effectiveSafetyDoc;
            patch.safety_verified_by = req.user.user_id;
            patch.safety_verified_at = new Date().toISOString();
            await supabase.rest("lifts", {
                method: "PATCH",
                query: `lift_id=eq.${encodeURIComponent(inst.lift_id)}`,
                body: {
                    safety_certified: true,
                    inspection_certificate_url: effectiveSafetyDoc,
                    lift_status: nextStage >= 13 ? "Active" : "Installing"
                }
            }).catch(() => {});
        }

        const updated = await supabase.rest("installations", {
            method: "PATCH",
            query: `installation_id=eq.${encodeURIComponent(id)}`,
            body: patch
        });

        await supabase.rest("installation_progress", {
            method: "POST",
            body: {
                installation_id: id,
                stage_number: nextStage,
                stage_name: stageObj.name,
                notes: notes || null,
                photo_url: photo_url || null,
                document_url: document_url || safety_inspection_doc || null,
                updated_by: req.user.user_id
            }
        });

        if (inst.customers && inst.customers.user_id) {
            await supabase.rest("notifications", {
                method: "POST",
                body: {
                    user_id: inst.customers.user_id,
                    title: "Installation Progress Updated",
                    message: `Your elevator installation advanced to Stage ${nextStage}/14: ${stageObj.name}.`,
                    notification_type: "installation_progress",
                    metadata: { installation_id: id, stage: nextStage }
                }
            }).catch(() => {});
        }

        await logActivity(req.user.user_id, `Installation Stage ${nextStage}: ${stageObj.name}`, "installations", id, { notes });
        return res.status(200).json({ success: true, installation: updated && updated[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

// ================= ENQUIRIES & FEEDBACK =================
exports.listEnquiries = async (req, res) => {
    try {
        const rows = await supabase.rest("customer_enquiries", {
            query: "select=*,employees(employee_code,users(full_name))&order=created_at.desc"
        });
        return res.status(200).json({ success: true, enquiries: rows || [] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.createEnquiry = async (req, res) => {
    try {
        const { name, email, phone, building_type, floors, lift_category, city, requirements } = req.body;
        if (!name || !email) return res.status(400).json({ success: false, message: "Name and email are required." });
        const inserted = await supabase.rest("customer_enquiries", {
            method: "POST",
            body: {
                customer_id: req.customer ? req.customer.customer_id : null,
                name: String(name).trim(),
                email: String(email).trim().toLowerCase(),
                phone: phone || null,
                building_type: building_type || null,
                floors: floors ? Number(floors) : null,
                lift_category: lift_category || null,
                city: city || null,
                requirements: requirements || null,
                status: "New"
            }
        });
        return res.status(201).json({ success: true, enquiry: inserted && inserted[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.updateEnquiry = async (req, res) => {
    try {
        const updated = await supabase.rest("customer_enquiries", {
            method: "PATCH",
            query: `enquiry_id=eq.${encodeURIComponent(req.params.id)}`,
            body: req.body
        });
        return res.status(200).json({ success: true, enquiry: updated && updated[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.listFeedback = async (req, res) => {
    try {
        let query = "select=*,customers(customer_code,building_name,users(full_name))&order=created_at.desc";
        if (req.user.role === "Customer" && req.customer) {
            query += `&customer_id=eq.${encodeURIComponent(req.customer.customer_id)}`;
        }
        const rows = await supabase.rest("feedback", { query });
        return res.status(200).json({ success: true, feedback: rows || [] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.submitFeedback = async (req, res) => {
    try {
        if (!req.customer) return res.status(403).json({ success: false, message: "Customer profile required." });
        const { service_id, complaint_id, rating, comments } = req.body;
        if (!rating || Number(rating) < 1 || Number(rating) > 5) {
            return res.status(400).json({ success: false, message: "Rating between 1 and 5 is required." });
        }
        const inserted = await supabase.rest("feedback", {
            method: "POST",
            body: {
                customer_id: req.customer.customer_id,
                service_id: service_id || null,
                complaint_id: complaint_id || null,
                rating: Number(rating),
                comments: comments || null
            }
        });
        return res.status(201).json({ success: true, feedback: inserted && inserted[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

// ================= SMART TECHNICIAN RECOMMENDATION & SERVICE REPORTS =================
exports.recommendTechnicians = async (req, res) => {
    try {
        const [employees, openComplaints, openServices] = await Promise.all([
            supabase.rest("employees", { query: "select=employee_id,employee_code,department,designation,skills,employee_status,rating,users(full_name,phone)&employee_status=eq.Active" }),
            supabase.rest("complaints", { query: "select=assigned_employee,complaint_status&complaint_status=not.in.(Resolved,Closed)" }),
            supabase.rest("services", { query: "select=employee_id,service_status&service_status=in.(Scheduled,In Progress)" })
        ]);

        const scored = (employees || []).map((e) => {
            const cCount = (openComplaints || []).filter((c) => c.assigned_employee === e.employee_id).length;
            const sCount = (openServices || []).filter((s) => s.employee_id === e.employee_id).length;
            return {
                employee_id: e.employee_id,
                employee_code: e.employee_code,
                name: (e.users && e.users.full_name) || e.employee_code,
                designation: e.designation,
                department: e.department,
                skills: e.skills || [],
                rating: e.rating,
                activeWorkload: cCount + sCount
            };
        }).sort((a, b) => a.activeWorkload - b.activeWorkload || Number(b.rating || 0) - Number(a.rating || 0));

        return res.status(200).json({ success: true, technicians: scored });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.customerConfirmComplaint = async (req, res) => {
    try {
        if (!req.customer) return res.status(403).json({ success: false, message: "Customer access required." });
        const { id } = req.params;
        const rows = await supabase.rest("complaints", {
            query: `select=*&complaint_id=eq.${encodeURIComponent(id)}&customer_id=eq.${encodeURIComponent(req.customer.customer_id)}&limit=1`
        });
        if (!rows || !rows[0]) return res.status(404).json({ success: false, message: "Complaint not found." });

        const updated = await supabase.rest("complaints", {
            method: "PATCH",
            query: `complaint_id=eq.${encodeURIComponent(id)}`,
            body: {
                complaint_status: "Closed",
                customer_confirmed: true,
                resolved_at: rows[0].resolved_at || new Date().toISOString()
            }
        });
        return res.status(200).json({ success: true, complaint: updated && updated[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.submitServiceReport = async (req, res) => {
    try {
        if (!req.employee) return res.status(403).json({ success: false, message: "Employee access required." });
        const { service_id, complaint_id, findings, parts_used, before_photo_url, after_photo_url, report_pdf_url } = req.body;
        if (!findings) return res.status(400).json({ success: false, message: "Service findings summary is required." });

        const inserted = await supabase.rest("service_reports", {
            method: "POST",
            body: {
                service_id: service_id || null,
                complaint_id: complaint_id || null,
                employee_id: req.employee.employee_id,
                findings: String(findings).trim(),
                parts_used: Array.isArray(parts_used) ? parts_used : [],
                before_photo_url: before_photo_url || null,
                after_photo_url: after_photo_url || null,
                report_pdf_url: report_pdf_url || null
            }
        });

        if (service_id) {
            const svcRows = await supabase.rest("services", {
                query: `select=service_number,customers(users(full_name,email))&service_id=eq.${encodeURIComponent(service_id)}&limit=1`
            }).catch(() => []);
            const svc = svcRows && svcRows[0];
            if (svc && svc.customers && svc.customers.users && svc.customers.users.email) {
                const siteUrl = getPublicSiteUrl(req, { required: false }) || "";
                await sendTemplatedEmail({
                    to: svc.customers.users.email,
                    subject: `LAVISH Service Report Ready — ${svc.service_number || service_id}`,
                    template: "service-completed",
                    vars: {
                        SITE_URL: siteUrl,
                        FULL_NAME: svc.customers.users.full_name || "Valued Customer",
                        SERVICE_NUMBER: svc.service_number || service_id,
                        PORTAL_URL: siteUrl ? `${siteUrl}/pages/user/user-dashboard.html#services` : "/pages/user/user-dashboard.html#services"
                    }
                }).catch(() => {});
            }
        }
        return res.status(201).json({ success: true, report: inserted && inserted[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.listServiceReports = async (req, res) => {
    try {
        let query = "select=*,employees(employee_code,users(full_name)),services(service_number,service_type),complaints(complaint_number,complaint_title)&order=created_at.desc";
        if (req.user.role === "Employee" && req.employee) {
            query += `&employee_id=eq.${encodeURIComponent(req.employee.employee_id)}`;
        }
        const reports = await supabase.rest("service_reports", { query });
        return res.status(200).json({ success: true, reports: reports || [] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

// ================= AMC CONTRACTS & MAINTENANCE CALENDAR =================
exports.listAmcAndSchedules = async (req, res) => {
    try {
        let amcQuery = "select=*,customers(customer_code,building_name,users(full_name,email,user_id)),lifts(lift_code,lift_name,lift_model),employees(employee_code,users(full_name))&order=expiry_date.asc";
        let schQuery = "select=*,lifts(lift_name,lift_model),customers(building_name,users(full_name)),employees(employee_code,users(full_name))&order=due_date.asc";
        if (req.user.role === "Customer" && req.customer) {
            amcQuery += `&customer_id=eq.${encodeURIComponent(req.customer.customer_id)}`;
            schQuery += `&customer_id=eq.${encodeURIComponent(req.customer.customer_id)}`;
        } else if (req.user.role === "Employee" && req.employee) {
            amcQuery += `&assigned_technician=eq.${encodeURIComponent(req.employee.employee_id)}`;
            schQuery += `&employee_id=eq.${encodeURIComponent(req.employee.employee_id)}`;
        }

        const [contracts, schedules] = await Promise.all([
            supabase.rest("amc_contracts", { query: amcQuery }),
            supabase.rest("maintenance_schedules", { query: schQuery })
        ]);
        return res.status(200).json({ success: true, contracts: contracts || [], schedules: schedules || [] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.createAmcContract = async (req, res) => {
    try {
        const { customer_id, lift_id, contract_type, start_date, expiry_date, contract_value, payment_schedule, assigned_technician, maintenance_frequency, included_services, contract_doc_url } = req.body;
        if (!customer_id || !start_date || !expiry_date) {
            return res.status(400).json({ success: false, message: "Customer, start date, and expiry date are required." });
        }

        const inserted = await supabase.rest("amc_contracts", {
            method: "POST",
            body: {
                amc_number: "",
                customer_id,
                lift_id: lift_id || null,
                contract_type: contract_type || "Comprehensive",
                start_date,
                expiry_date,
                contract_value: Number(contract_value || 0),
                payment_schedule: payment_schedule || "Annual",
                assigned_technician: assigned_technician || null,
                maintenance_frequency: maintenance_frequency || "Monthly",
                included_services: Array.isArray(included_services) ? included_services : [],
                contract_doc_url: contract_doc_url || null,
                status: "Active"
            }
        });
        const amc = inserted && inserted[0];

        if (amc && lift_id) {
            // Generate initial upcoming maintenance schedule entry cleanly
            await supabase.rest("maintenance_schedules", {
                method: "POST",
                body: {
                    amc_id: amc.amc_id,
                    lift_id,
                    customer_id,
                    employee_id: assigned_technician || null,
                    due_date: start_date,
                    status: "Scheduled",
                    notes: `${contract_type || "Comprehensive"} AMC Visit (${maintenance_frequency || "Monthly"})`
                }
            }).catch(() => {});
        }

        await supabase.rest("customers", {
            method: "PATCH",
            query: `customer_id=eq.${encodeURIComponent(customer_id)}`,
            body: {
                amc_plan: contract_type || "Comprehensive",
                amc_status: "Active",
                amc_expiry: expiry_date
            }
        }).catch(() => {});

        await logActivity(req.user.user_id, "Created AMC Contract", "amc_contracts", amc && amc.amc_number);
        return res.status(201).json({ success: true, contract: amc });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.updateMaintenanceSchedule = async (req, res) => {
    try {
        const { id } = req.params;
        const patch = { ...req.body };
        if (patch.status === "Completed" && !patch.completed_at) {
            patch.completed_at = new Date().toISOString();
        }
        const updated = await supabase.rest("maintenance_schedules", {
            method: "PATCH",
            query: `schedule_id=eq.${encodeURIComponent(id)}`,
            body: patch
        });
        return res.status(200).json({ success: true, schedule: updated && updated[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.runScheduledReminders = async (req, res) => {
    try {
        // Guard Vercel Cron calls or allow Super Admin manual trigger
        const cronSecret = process.env.CRON_SECRET;
        if (!req.user) {
            const authHeader = req.headers.authorization || "";
            if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
                return res.status(401).json({ success: false, message: "Unauthorized cron trigger." });
            }
        }

        const todayStr = getIstDateString(new Date());
        const todayMs = new Date(`${todayStr}T00:00:00Z`).getTime();
        const contracts = await supabase.rest("amc_contracts", {
            query: "select=*,customers(customer_code,building_name,user_id,users(full_name,email))&status=in.(Active,Pending Renewal)"
        }).catch(() => []);

        const remindersSent = [];
        const siteUrl = getPublicSiteUrl(req, { required: false }) || "";

        for (const c of contracts || []) {
            const expMs = new Date(`${c.expiry_date}T00:00:00Z`).getTime();
            const daysLeft = Math.round((expMs - todayMs) / 86400000);

            let stage = null;
            if (daysLeft <= 0) stage = "EXPIRED";
            else if (daysLeft <= 7) stage = "7D";
            else if (daysLeft <= 15) stage = "15D";
            else if (daysLeft <= 30) stage = "30D";

            if (stage && c.last_reminder_stage !== stage) {
                await supabase.rest("amc_contracts", {
                    method: "PATCH",
                    query: `amc_id=eq.${encodeURIComponent(c.amc_id)}`,
                    body: {
                        last_reminder_stage: stage,
                        status: stage === "EXPIRED" ? "Expired" : "Pending Renewal"
                    }
                });

                if (c.customers && c.customers.user_id) {
                    await supabase.rest("notifications", {
                        method: "POST",
                        body: {
                            user_id: c.customers.user_id,
                            title: stage === "EXPIRED" ? "AMC Contract Expired" : `AMC Renewal Reminder (${daysLeft}d left)`,
                            message: `Contract ${c.amc_number} (${c.contract_type}) expires on ${c.expiry_date}.`,
                            notification_type: "amc_renewal",
                            metadata: { amc_id: c.amc_id, days_left: daysLeft }
                        }
                    }).catch(() => {});

                    if (c.customers.users && c.customers.users.email) {
                        await sendTemplatedEmail({
                            to: c.customers.users.email,
                            subject: `LAVISH AMC Renewal Notice — ${c.amc_number}`,
                            template: "amc-renewal",
                            vars: {
                                SITE_URL: siteUrl,
                                FULL_NAME: c.customers.users.full_name,
                                AMC_NUMBER: c.amc_number,
                                EXPIRY_DATE: c.expiry_date,
                                PORTAL_URL: siteUrl ? `${siteUrl}/pages/user/user-dashboard.html#amc` : "/pages/user/user-dashboard.html#amc"
                            }
                        }).catch(() => {});
                    }
                }
                remindersSent.push({ amc_number: c.amc_number, stage, daysLeft });
            }
        }

        // Flag overdue preventive maintenance schedules cleanly
        await supabase.rest("maintenance_schedules", {
            method: "PATCH",
            query: `status=eq.Scheduled&due_date=lt.${todayStr}`,
            body: { status: "Overdue" }
        }).catch(() => {});

        return res.status(200).json({ success: true, date: todayStr, remindersSent });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

// ================= INVENTORY, SUPPLIERS, PURCHASE ORDERS & MATERIAL REQUESTS =================
exports.listInventorySuite = async (req, res) => {
    try {
        const [parts, suppliers, purchaseOrders, materialRequests, transactions] = await Promise.all([
            supabase.rest("inventory", { query: "select=*,suppliers(name)&order=part_name.asc" }),
            supabase.rest("suppliers", { query: "select=*&order=name.asc" }),
            supabase.rest("purchase_orders", { query: "select=*,suppliers(name)&order=created_at.desc&limit=100" }),
            supabase.rest("material_requests", { query: "select=*,inventory(part_code,part_name,unit,available_quantity),employees(employee_code,users(full_name))&order=created_at.desc&limit=100" }),
            supabase.rest("stock_transactions", { query: "select=*,inventory(part_code,part_name),users(full_name)&order=created_at.desc&limit=100" })
        ]);
        return res.status(200).json({
            success: true,
            parts: parts || [],
            suppliers: suppliers || [],
            purchaseOrders: purchaseOrders || [],
            materialRequests: materialRequests || [],
            transactions: transactions || []
        });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.createSupplier = async (req, res) => {
    try {
        const { name, contact_name, email, phone, gst_number, address } = req.body;
        if (!name) return res.status(400).json({ success: false, message: "Supplier name is required." });
        const inserted = await supabase.rest("suppliers", {
            method: "POST",
            body: { name: String(name).trim(), contact_name, email, phone, gst_number, address }
        });
        return res.status(201).json({ success: true, supplier: inserted && inserted[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.upsertPart = async (req, res) => {
    try {
        const { part_id, part_code, part_name, category, supplier_id, available_quantity, minimum_stock, purchase_price, selling_price, warehouse_location, unit } = req.body;
        if (!part_name || !category) return res.status(400).json({ success: false, message: "Part name and category are required." });

        const payload = {
            part_code: part_code || `LAV-PRT-${Date.now().toString().slice(-5)}`,
            part_name: String(part_name).trim(),
            category,
            supplier_id: supplier_id || null,
            minimum_stock: Number(minimum_stock ?? 5),
            purchase_price: Number(purchase_price || 0),
            selling_price: Number(selling_price || 0),
            warehouse_location: warehouse_location || null,
            unit: unit || "pcs"
        };
        if (!part_id && available_quantity !== undefined) {
            payload.available_quantity = Math.max(0, Number(available_quantity || 0));
        }

        const saved = part_id
            ? await supabase.rest("inventory", { method: "PATCH", query: `part_id=eq.${encodeURIComponent(part_id)}`, body: payload })
            : await supabase.rest("inventory", { method: "POST", body: payload });
        return res.status(part_id ? 200 : 201).json({ success: true, part: saved && saved[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.applyStockTransaction = async (req, res) => {
    try {
        const { part_id, txn_type, quantity, ref_type, ref_id, notes } = req.body;
        if (!part_id || !txn_type || !quantity) {
            return res.status(400).json({ success: false, message: "Part, transaction type, and positive quantity are required." });
        }
        const rpcRes = await supabase.supabaseFetch("/rest/v1/rpc/erp_apply_stock_transaction", {
            method: "POST",
            useSecret: true,
            body: {
                p_part_id: part_id,
                p_txn_type: txn_type,
                p_quantity: Number(quantity),
                p_ref_type: ref_type || "Manual",
                p_ref_id: ref_id || null,
                p_notes: notes || null,
                p_actor_id: req.user.user_id
            }
        });
        await logActivity(req.user.user_id, `Stock ${txn_type}`, "inventory", part_id, rpcRes);
        return res.status(200).json({ success: true, result: rpcRes });
    } catch (err) {
        return res.status(err.statusCode === 400 ? 400 : (err.statusCode || 500)).json({ success: false, message: err.message });
    }
};

exports.createPurchaseOrder = async (req, res) => {
    try {
        const { supplier_id, items, total_cost } = req.body;
        if (!supplier_id) return res.status(400).json({ success: false, message: "Supplier is required." });
        const inserted = await supabase.rest("purchase_orders", {
            method: "POST",
            body: {
                po_number: "",
                supplier_id,
                items: Array.isArray(items) ? items : [],
                total_cost: Number(total_cost || 0),
                status: "Ordered",
                ordered_by: req.user.user_id
            }
        });
        return res.status(201).json({ success: true, purchaseOrder: inserted && inserted[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.receivePurchaseOrder = async (req, res) => {
    try {
        const { id } = req.params;
        const rows = await supabase.rest("purchase_orders", { query: `select=*&po_id=eq.${encodeURIComponent(id)}&limit=1` });
        const po = rows && rows[0];
        if (!po) return res.status(404).json({ success: false, message: "Purchase order not found." });
        if (po.status === "Received") return res.status(400).json({ success: false, message: "Purchase order already received." });

        for (const item of po.items || []) {
            if (item.part_id && Number(item.quantity) > 0) {
                await supabase.supabaseFetch("/rest/v1/rpc/erp_apply_stock_transaction", {
                    method: "POST",
                    useSecret: true,
                    body: {
                        p_part_id: item.part_id,
                        p_txn_type: "Inward",
                        p_quantity: Number(item.quantity),
                        p_ref_type: "PO",
                        p_ref_id: po.po_number,
                        p_notes: `Received from PO ${po.po_number}`,
                        p_actor_id: req.user.user_id
                    }
                });
            }
        }
        const updated = await supabase.rest("purchase_orders", {
            method: "PATCH",
            query: `po_id=eq.${encodeURIComponent(id)}`,
            body: { status: "Received", received_at: new Date().toISOString() }
        });
        return res.status(200).json({ success: true, purchaseOrder: updated && updated[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.submitMaterialRequest = async (req, res) => {
    try {
        if (!req.employee) return res.status(403).json({ success: false, message: "Employee access required." });
        const { part_id, quantity, service_id, complaint_id, reason } = req.body;
        if (!part_id || !quantity || Number(quantity) <= 0) {
            return res.status(400).json({ success: false, message: "Part and positive quantity are required." });
        }
        const inserted = await supabase.rest("material_requests", {
            method: "POST",
            body: {
                mr_number: "",
                employee_id: req.employee.employee_id,
                part_id,
                quantity: Number(quantity),
                service_id: service_id || null,
                complaint_id: complaint_id || null,
                reason: reason || null,
                status: "Pending"
            }
        });

        const admins = await supabase.rest("users", { query: "select=user_id&role=in.(Super%20Administrator,Administrator)&account_status=eq.Active" }).catch(() => []);
        for (const a of admins || []) {
            await supabase.rest("notifications", {
                method: "POST",
                body: {
                    user_id: a.user_id,
                    title: "Material Request Submitted",
                    message: `${req.user.full_name} requested spare parts (${inserted && inserted[0] && inserted[0].mr_number}).`,
                    notification_type: "material_request"
                }
            }).catch(() => {});
        }
        return res.status(201).json({ success: true, request: inserted && inserted[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.listEmployeeMaterialRequests = async (req, res) => {
    try {
        if (!req.employee) return res.status(403).json({ success: false, message: "Employee profile required." });
        const [requests, parts] = await Promise.all([
            supabase.rest("material_requests", {
                query: `select=*,inventory(part_code,part_name,unit,available_quantity)&employee_id=eq.${encodeURIComponent(req.employee.employee_id)}&order=created_at.desc`
            }),
            supabase.rest("inventory", { query: "select=part_id,part_code,part_name,category,available_quantity,unit&order=part_name.asc" })
        ]);
        return res.status(200).json({ success: true, requests: requests || [], parts: parts || [] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.decideMaterialRequest = async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body;
        if (!["Approved", "Issued", "Rejected"].includes(status)) {
            return res.status(400).json({ success: false, message: "Invalid material request decision." });
        }

        const rows = await supabase.rest("material_requests", {
            query: `select=*,employees(user_id)&request_id=eq.${encodeURIComponent(id)}&limit=1`
        });
        const mr = rows && rows[0];
        if (!mr) return res.status(404).json({ success: false, message: "Material request not found." });
        if (mr.status === "Issued") return res.status(400).json({ success: false, message: "Material already issued." });

        if (status === "Issued") {
            await supabase.supabaseFetch("/rest/v1/rpc/erp_apply_stock_transaction", {
                method: "POST",
                useSecret: true,
                body: {
                    p_part_id: mr.part_id,
                    p_txn_type: "Outward",
                    p_quantity: Number(mr.quantity),
                    p_ref_type: "MR",
                    p_ref_id: mr.mr_number,
                    p_notes: `Issued to ${mr.mr_number}`,
                    p_actor_id: req.user.user_id
                }
            });
        }

        const updated = await supabase.rest("material_requests", {
            method: "PATCH",
            query: `request_id=eq.${encodeURIComponent(id)}`,
            body: { status, reviewed_by: req.user.user_id, reviewed_at: new Date().toISOString() }
        });

        if (mr.employees && mr.employees.user_id) {
            await supabase.rest("notifications", {
                method: "POST",
                body: {
                    user_id: mr.employees.user_id,
                    title: `Material Request ${status}`,
                    message: `Your spare parts request ${mr.mr_number} has been ${status.toLowerCase()}.`,
                    notification_type: "material_request"
                }
            }).catch(() => {});
        }
        return res.status(200).json({ success: true, request: updated && updated[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

// ================= ANNOUNCEMENTS, RBAC MATRIX & NOTIFICATION PREFS =================
exports.listAnnouncements = async (req, res) => {
    try {
        let query = "select=*,users(full_name)&is_active=eq.true&order=created_at.desc&limit=50";
        if (req.user.role === "Employee") query += "&target_audience=in.(All,Employees)";
        else if (req.user.role === "Customer") query += "&target_audience=in.(All,Customers)";
        const rows = await supabase.rest("announcements", { query });
        return res.status(200).json({ success: true, announcements: rows || [] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.createAnnouncement = async (req, res) => {
    try {
        const { title, body, target_audience, priority, send_email } = req.body;
        if (!title || !body) return res.status(400).json({ success: false, message: "Title and message body are required." });

        const inserted = await supabase.rest("announcements", {
            method: "POST",
            body: {
                title: String(title).trim(),
                body: String(body).trim(),
                target_audience: target_audience || "All",
                priority: priority || "Normal",
                published_by: req.user.user_id
            }
        });

        let userQuery = "select=user_id,email,full_name&account_status=eq.Active";
        if (target_audience === "Employees") userQuery += "&role=eq.Employee";
        else if (target_audience === "Customers") userQuery += "&role=eq.Customer";
        else if (target_audience === "Administrators") userQuery += "&role=in.(Super%20Administrator,Administrator)";

        const recipients = await supabase.rest("users", { query: userQuery }).catch(() => []);
        const siteUrl = getPublicSiteUrl(req, { required: false }) || "";
        for (const u of recipients || []) {
            await supabase.rest("notifications", {
                method: "POST",
                body: { user_id: u.user_id, title: `[${priority || "Notice"}] ${title}`, message: body, notification_type: "announcement" }
            }).catch(() => {});
            if (send_email && u.email) {
                await sendTemplatedEmail({
                    to: u.email,
                    subject: `LAVISH Announcement: ${title}`,
                    template: "company-announcement",
                    vars: { SITE_URL: siteUrl, FULL_NAME: u.full_name, TITLE: title, BODY: body, PORTAL_URL: siteUrl || "/" }
                }).catch(() => {});
            }
        }
        return res.status(201).json({ success: true, announcement: inserted && inserted[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.getPermissionsMatrix = async (req, res) => {
    try {
        const [roles, permissions, rolePerms] = await Promise.all([
            supabase.rest("roles", { query: "select=*&order=role_name.asc" }),
            supabase.rest("permissions", { query: "select=*&order=module_key.asc,action_key.asc" }),
            supabase.rest("role_permissions", { query: "select=*&order=role_name.asc,module_key.asc" })
        ]);
        return res.status(200).json({
            success: true,
            roles: roles || [],
            permissions: permissions || [],
            rolePermissions: rolePerms || []
        });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.updateRolePermission = async (req, res) => {
    try {
        const { role_name, module_key, action_key, allowed } = req.body;
        if (!role_name || !module_key || !action_key) {
            return res.status(400).json({ success: false, message: "Role, module, and action are required." });
        }
        if (role_name === "Super Administrator" && allowed === false) {
            return res.status(400).json({ success: false, message: "Super Administrator base privileges cannot be disabled." });
        }
        const saved = await supabase.rest("role_permissions", {
            method: "POST",
            prefer: "return=representation,resolution=merge-duplicates",
            query: "on_conflict=role_name,module_key,action_key",
            body: { role_name, module_key, action_key, allowed: Boolean(allowed), updated_at: new Date().toISOString() }
        });
        await logActivity(req.user.user_id, "Updated Role Permission", "role_permissions", `${role_name}:${module_key}:${action_key}`, { allowed });
        return res.status(200).json({ success: true, permission: saved && saved[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.getNotificationPreferences = async (req, res) => {
    try {
        const rows = await supabase.rest("notification_preferences", {
            query: `select=*&user_id=eq.${encodeURIComponent(req.user.user_id)}&limit=1`
        });
        return res.status(200).json({
            success: true,
            preferences: (rows && rows[0]) || {
                email_enabled: true,
                realtime_enabled: true,
                amc_reminders: true,
                invoice_alerts: true
            }
        });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.updateNotificationPreferences = async (req, res) => {
    try {
        const payload = {
            user_id: req.user.user_id,
            email_enabled: req.body.email_enabled !== false,
            realtime_enabled: req.body.realtime_enabled !== false,
            amc_reminders: req.body.amc_reminders !== false,
            invoice_alerts: req.body.invoice_alerts !== false,
            updated_at: new Date().toISOString()
        };
        const saved = await supabase.rest("notification_preferences", {
            method: "POST",
            prefer: "return=representation,resolution=merge-duplicates",
            query: "on_conflict=user_id",
            body: payload
        });
        return res.status(200).json({ success: true, preferences: saved && saved[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};
