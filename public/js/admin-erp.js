/**
 * LAVISH Administrator Extended ERP Modules Controller (admin-erp.js)
 * Connects all Workforce, Attendance, Leave, Payroll, Installations (14 Stages),
 * AMC, Inventory, Finance, Communication, RBAC Matrix & 18 Report Exports.
 */
(function (global) {
    const ext = {
        org: null,
        attendanceLive: null,
        leaves: [],
        payroll: [],
        expenses: [],
        installations: [],
        amc: { contracts: [], schedules: [] },
        inventory: { parts: [], suppliers: [], purchaseOrders: [], materialRequests: [], transactions: [] },
        enquiries: [],
        feedback: [],
        techReports: [],
        announcements: [],
        supportMessages: [],
        permissionsMatrix: null
    };

    const fmtInr = (v) => (global.LavishERP ? LavishERP.formatInr(v) : LavishUI.formatCurrency(v));

    async function loadOrgMeta() {
        const res = await LavishAPI.get("/api/admin/org/metadata");
        ext.org = res;
        const shiftSel = document.getElementById("empShiftSelect");
        if (shiftSel) {
            shiftSel.innerHTML = `<option value="">Default Shift</option>` + (res.shifts || []).map((s) => `<option value="${s.shift_id}">${LavishUI.escapeHtml(s.shift_name)} (${s.start_time.slice(0, 5)}-${s.end_time.slice(0, 5)})</option>`).join("");
        }
        const locSel = document.getElementById("empLocSelect");
        if (locSel) {
            locSel.innerHTML = `<option value="">Work Location (Optional)</option>` + (res.workLocations || []).map((l) => `<option value="${l.location_id}">${LavishUI.escapeHtml(l.location_name)}</option>`).join("");
        }

        const emps = global._adminState ? global._adminState.employees : [];
        const dBody = document.getElementById("deptsTableBody");
        if (dBody) {
            dBody.innerHTML = (res.departments || []).map((d) => `
                <tr><td><strong>${LavishUI.escapeHtml(d.name)}</strong></td><td>${LavishUI.escapeHtml(d.code || "—")}</td><td>${emps.filter((e) => e.department === d.name).length}</td></tr>
            `).join("");
        }
        const desBody = document.getElementById("desigsTableBody");
        if (desBody) {
            desBody.innerHTML = (res.designations || []).map((d) => `
                <tr><td><strong>${LavishUI.escapeHtml(d.title)}</strong></td><td>Level ${d.level_rank}</td><td><span class="status-pill Active">Active</span></td></tr>
            `).join("");
        }
        const holBody = document.getElementById("holidaysBody");
        if (holBody) {
            holBody.innerHTML = (res.holidays || []).length ? res.holidays.map((h) => `
                <tr><td>${LavishUI.formatDate(h.holiday_date)}</td><td>${LavishUI.escapeHtml(h.title)}</td><td>${LavishUI.escapeHtml(h.holiday_type)}</td><td><button class="btn-lavish btn-silver btn-sm" onclick="AdminERP.deleteHoliday('${h.holiday_id}')">Remove</button></td></tr>
            `).join("") : `<tr><td colspan="4" class="empty-state">No holidays configured yet.</td></tr>`;
        }
    }

    async function loadAttendanceLive() {
        const filterDate = document.getElementById("attFilterDate")?.value || "";
        const qs = filterDate ? `?date=${encodeURIComponent(filterDate)}` : "";
        const res = await LavishAPI.get(`/api/admin/attendance/live${qs}`);
        ext.attendanceLive = res;
        const sum = res.summary || {};

        const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
        set("attSumTotal", sum.totalEmployees ?? 0);
        set("attSumPresent", sum.presentToday ?? 0);
        set("attSumAbsent", sum.absentToday ?? 0);
        set("attSumLate", sum.lateArrivals ?? 0);
        set("attSumWorking", sum.currentlyWorking ?? 0);
        set("attSumApprovals", sum.pendingApprovals ?? 0);

        const attRows = res.attendance || [];
        const tbody = document.getElementById("attendanceTableBody");
        if (tbody) {
            tbody.innerHTML = attRows.length ? attRows.map((a) => `
                <tr>
                    <td>${LavishUI.formatDate(a.attendance_date)}</td>
                    <td><strong>${LavishUI.escapeHtml(a.employees && a.employees.users ? a.employees.users.full_name : "—")}</strong><br><small>${LavishUI.escapeHtml(a.employees ? a.employees.employee_code : "")}</small></td>
                    <td>${LavishUI.escapeHtml(a.check_in_location_name || "—")}${a.check_in_distance_m !== null && a.check_in_distance_m !== undefined ? ` (${a.check_in_distance_m}m)` : ""}</td>
                    <td>${a.check_in ? new Date(a.check_in).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" }) : "—"}</td>
                    <td>${a.check_out ? new Date(a.check_out).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" }) : "—"}</td>
                    <td>${a.net_working_hours ?? a.working_hours ?? "—"}h / OT ${a.overtime_hours || 0}h</td>
                    <td><span class="status-pill ${a.attendance_status}">${LavishUI.escapeHtml(a.attendance_status)}</span></td>
                    <td><span class="status-pill ${a.approval_status}">${LavishUI.escapeHtml(a.approval_status || "Approved")}</span></td>
                    <td><button class="btn-lavish btn-outline btn-sm" onclick="AdminERP.openEditAttendance('${a.attendance_id}')">Audit Edit</button></td>
                </tr>
            `).join("") : `<tr><td colspan="9" class="empty-state">No attendance records found.</td></tr>`;
            LavishUI.enhanceTable({ tableId: "attendanceTable", searchInputId: "attSearchInput", filterSelectId: "attStatusFilter", filterColIndex: 6, paginationId: "attPager" });
        }

        const liveRows = attRows.filter((a) => a.check_in && !a.check_out);
        const liveBody = document.getElementById("liveFieldStaffBody");
        if (liveBody) {
            liveBody.innerHTML = liveRows.length ? liveRows.map((a) => `
                <tr>
                    <td>${LavishUI.escapeHtml(a.employees ? a.employees.employee_code : "—")}</td>
                    <td>${LavishUI.escapeHtml(a.employees && a.employees.users ? a.employees.users.full_name : "—")}</td>
                    <td><span class="status-pill ${a.attendance_status}">${LavishUI.escapeHtml(a.attendance_status)}</span></td>
                    <td>${LavishUI.escapeHtml(a.check_in_location_name || "Office")}</td>
                    <td>${a.check_in_lat ? `${Number(a.check_in_lat).toFixed(4)}, ${Number(a.check_in_lng).toFixed(4)} (${a.check_in_within_geofence ? "In Radius" : "Outside Geofence"})` : "No GPS"}</td>
                    <td>${new Date(a.check_in).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" })} IST</td>
                </tr>
            `).join("") : `<tr><td colspan="6" class="empty-state">No staff currently checked in.</td></tr>`;
        }

        const corrBody = document.getElementById("attCorrectionsBody");
        const corrs = res.corrections || [];
        if (corrBody) {
            corrBody.innerHTML = corrs.length ? corrs.map((c) => `
                <tr>
                    <td>${LavishUI.formatDate(c.target_date)}</td>
                    <td>${LavishUI.escapeHtml(c.employees && c.employees.users ? c.employees.users.full_name : "—")}</td>
                    <td style="max-width:240px;white-space:normal;">${LavishUI.escapeHtml(c.reason)}</td>
                    <td><span class="status-pill ${c.status}">${LavishUI.escapeHtml(c.status)}</span></td>
                    <td>${c.status === "Pending"
                        ? `<button class="btn-lavish btn-lime btn-sm" onclick="AdminERP.reviewCorrection('${c.correction_id}','Approved')">Approve</button> <button class="btn-lavish btn-silver btn-sm" onclick="AdminERP.reviewCorrection('${c.correction_id}','Rejected')">Reject</button>`
                        : LavishUI.escapeHtml(c.reviewer_remarks || "Reviewed")}</td>
                </tr>
            `).join("") : `<tr><td colspan="5" class="empty-state">No attendance correction requests.</td></tr>`;
        }

        const shBody = document.getElementById("shiftsTableBody");
        if (shBody) {
            shBody.innerHTML = (res.shifts || []).map((s) => `
                <tr><td><strong>${LavishUI.escapeHtml(s.shift_name)}</strong></td><td>${LavishUI.escapeHtml(s.shift_type)}</td><td>${s.start_time.slice(0, 5)} – ${s.end_time.slice(0, 5)}</td><td>${s.grace_minutes}m grace / ${s.break_minutes}m break</td><td>${s.min_full_day_hours} hrs</td></tr>
            `).join("");
        }
        const wlBody = document.getElementById("workLocationsBody");
        if (wlBody) {
            wlBody.innerHTML = (res.locations || []).length ? res.locations.map((w) => `
                <tr><td><strong>${LavishUI.escapeHtml(w.location_name)}</strong></td><td>${LavishUI.escapeHtml(w.location_type)}</td><td>${Number(w.latitude).toFixed(5)}, ${Number(w.longitude).toFixed(5)}</td><td>${w.allowed_radius} m</td></tr>
            `).join("") : `<tr><td colspan="4" class="empty-state">No geofence locations configured.</td></tr>`;
        }
    }

    async function loadLeavesAndPayroll() {
        const [lvRes, payRes, expRes] = await Promise.all([
            LavishAPI.get("/api/admin/leaves"),
            LavishAPI.get("/api/admin/payroll"),
            LavishAPI.get("/api/admin/expenses")
        ]);
        ext.leaves = lvRes.leaves || [];
        ext.payroll = payRes.payroll || [];
        ext.expenses = expRes.expenses || [];

        const lvBody = document.getElementById("adminLeavesBody");
        if (lvBody) {
            lvBody.innerHTML = ext.leaves.length ? ext.leaves.map((l) => `
                <tr>
                    <td><strong>${LavishUI.escapeHtml(l.employees && l.employees.users ? l.employees.users.full_name : "—")}</strong></td>
                    <td>${LavishUI.escapeHtml(l.leave_types ? l.leave_types.name : "Leave")}</td>
                    <td>${LavishUI.formatDate(l.start_date)} &rarr; ${LavishUI.formatDate(l.end_date)}</td>
                    <td>${l.days_count}</td>
                    <td style="max-width:200px;white-space:normal;">${LavishUI.escapeHtml(l.reason)}</td>
                    <td><span class="status-pill ${l.status}">${LavishUI.escapeHtml(l.status)}</span></td>
                    <td>${l.status === "Pending"
                        ? `<button class="btn-lavish btn-lime btn-sm" onclick="AdminERP.decideLeave('${l.leave_id}','Approved')">Approve</button> <button class="btn-lavish btn-silver btn-sm" onclick="AdminERP.decideLeave('${l.leave_id}','Rejected')">Reject</button>`
                        : LavishUI.escapeHtml(l.reviewer_remarks || "Reviewed")}</td>
                </tr>
            `).join("") : `<tr><td colspan="7" class="empty-state">No leave applications.</td></tr>`;
        }

        const pBody = document.getElementById("adminPayrollBody");
        const prBody = document.getElementById("payrollReportBody");
        const rowsHtml = ext.payroll.length ? ext.payroll.map((p) => `
            <tr>
                <td>${String(p.pay_month).padStart(2, "0")}/${p.pay_year}</td>
                <td><strong>${LavishUI.escapeHtml(p.employees && p.employees.users ? p.employees.users.full_name : p.employees?.employee_code || "—")}</strong></td>
                <td>${p.present_days}d / ${p.unpaid_leave_days}d LWP</td>
                <td>${p.overtime_hours}h</td>
                <td>${fmtInr(p.gross_pay)}</td>
                <td>${fmtInr(Number(p.unpaid_deduction || 0) + Number(p.statutory_deductions || 0) + Number(p.advance_deduction || 0))}</td>
                <td><strong>${fmtInr(p.net_pay)}</strong></td>
                <td><span class="status-pill ${p.payroll_status}">${LavishUI.escapeHtml(p.payroll_status)}</span></td>
                <td>
                    ${p.payroll_status === "Draft" ? `<button class="btn-lavish btn-outline btn-sm" onclick="AdminERP.setPayrollStatus('${p.payroll_id}','Approved')">Approve</button>` : ""}
                    ${p.payroll_status === "Approved" ? `<button class="btn-lavish btn-outline btn-sm" onclick="AdminERP.setPayrollStatus('${p.payroll_id}','Locked')">Lock</button>` : ""}
                    ${p.payroll_status === "Locked" ? `<button class="btn-lavish btn-lime btn-sm" onclick="AdminERP.setPayrollStatus('${p.payroll_id}','Paid')">Mark Paid</button>` : ""}
                </td>
            </tr>
        `).join("") : `<tr><td colspan="9" class="empty-state">Generate monthly draft to compute payroll.</td></tr>`;
        if (pBody) pBody.innerHTML = rowsHtml;
        if (prBody) {
            prBody.innerHTML = ext.payroll.length ? ext.payroll.map((p) => `
                <tr><td>${String(p.pay_month).padStart(2, "0")}/${p.pay_year}</td><td>${LavishUI.escapeHtml(p.employees?.users?.full_name || "—")}</td><td>${fmtInr(p.gross_pay)}</td><td>${fmtInr(Number(p.unpaid_deduction || 0) + Number(p.statutory_deductions || 0))}</td><td><strong>${fmtInr(p.net_pay)}</strong></td><td><span class="status-pill ${p.payroll_status}">${p.payroll_status}</span></td></tr>
            `).join("") : `<tr><td colspan="6" class="empty-state">No payroll data.</td></tr>`;
        }

        const expBody = document.getElementById("adminExpensesBody");
        if (expBody) {
            expBody.innerHTML = ext.expenses.length ? ext.expenses.map((x) => `
                <tr>
                    <td>${LavishUI.escapeHtml(x.expense_number || "—")}</td>
                    <td>${LavishUI.escapeHtml(x.employees?.users?.full_name || "Company")}</td>
                    <td>${LavishUI.escapeHtml(x.title)}</td>
                    <td>${LavishUI.escapeHtml(x.category)}</td>
                    <td>${fmtInr(x.amount)}</td>
                    <td><span class="status-pill ${x.status}">${x.status}</span></td>
                    <td>${x.status === "Pending"
                        ? `<button class="btn-lavish btn-lime btn-sm" onclick="AdminERP.decideExpense('${x.expense_id}','Approved')">Approve</button> <button class="btn-lavish btn-silver btn-sm" onclick="AdminERP.decideExpense('${x.expense_id}','Rejected')">Reject</button>`
                        : "—"}</td>
                </tr>
            `).join("") : `<tr><td colspan="7" class="empty-state">No expense records.</td></tr>`;
        }
    }

    async function loadInstallationsAndAmc() {
        const [instRes, amcRes, trRes, enqRes, fbRes] = await Promise.all([
            LavishAPI.get("/api/admin/installations"),
            LavishAPI.get("/api/admin/amc"),
            LavishAPI.get("/api/admin/service-reports"),
            LavishAPI.get("/api/admin/enquiries"),
            LavishAPI.get("/api/admin/feedback")
        ]);
        ext.installations = instRes.installations || [];
        ext.stages = instRes.stages || [];
        ext.amc = amcRes;
        ext.techReports = trRes.reports || [];
        ext.enquiries = enqRes.enquiries || [];
        ext.feedback = fbRes.feedback || [];

        const renderInstCard = (inst) => {
            const stagesHtml = (ext.stages || []).map((st) => `
                <div class="stage-step-chip ${st.stage < inst.current_stage ? "done" : (st.stage === inst.current_stage ? "current" : "")}">${st.stage}. ${LavishUI.escapeHtml(st.name)}</div>
            `).join("");
            return `
                <div class="panel-card" style="margin-bottom:12px;">
                    <div class="panel-head">
                        <div>
                            <strong>${LavishUI.escapeHtml(inst.lifts?.lift_name || "Elevator")}</strong> (${LavishUI.escapeHtml(inst.lifts?.lift_code || "")}) &middot;
                            <small>${LavishUI.escapeHtml(inst.customers?.users?.full_name || "Customer")}</small>
                        </div>
                        <span class="status-pill ${inst.status}">${inst.progress_pct}% &middot; Stage ${inst.current_stage}/14: ${LavishUI.escapeHtml(inst.stage_name)}</span>
                    </div>
                    <div class="stage-progress-track">${stagesHtml}</div>
                    <div class="form-grid-4" style="margin-top:10px;">
                        <select class="form-control" id="inst-st-${inst.installation_id}">
                            ${(ext.stages || []).map((st) => `<option value="${st.stage}" ${st.stage === inst.current_stage ? "selected" : ""}>${st.stage}. ${LavishUI.escapeHtml(st.name)}</option>`).join("")}
                        </select>
                        <input type="text" class="form-control" id="inst-doc-${inst.installation_id}" value="${LavishUI.escapeHtml(inst.safety_inspection_doc || "")}" placeholder="Safety Inspection Certificate URL (Req for 12+)">
                        <input type="text" class="form-control" id="inst-note-${inst.installation_id}" placeholder="Stage update notes">
                        <button type="button" class="btn-lavish btn-lime btn-sm" onclick="AdminERP.updateInstallStage('${inst.installation_id}')">Advance Stage</button>
                    </div>
                </div>
            `;
        };
        const html = ext.installations.length ? ext.installations.map(renderInstCard).join("") : `<div class="empty-state">No elevator installation projects started yet.</div>`;
        if (document.getElementById("installationsListBox")) document.getElementById("installationsListBox").innerHTML = html;
        if (document.getElementById("installProgressControlBox")) document.getElementById("installProgressControlBox").innerHTML = html;

        const amcBody = document.getElementById("amcRegistryBody");
        if (amcBody) {
            amcBody.innerHTML = (amcRes.contracts || []).length ? amcRes.contracts.map((c) => `
                <tr><td><strong>${LavishUI.escapeHtml(c.amc_number)}</strong></td><td>${LavishUI.escapeHtml(c.customers?.users?.full_name || "—")}</td><td>${LavishUI.escapeHtml(c.contract_type)}</td><td>${fmtInr(c.contract_value)}</td><td>${LavishUI.formatDate(c.expiry_date)}</td><td><span class="status-pill ${c.status}">${c.status}</span></td></tr>
            `).join("") : `<tr><td colspan="6" class="empty-state">No AMC contracts registered.</td></tr>`;
        }
        const mBody = document.getElementById("maintCalendarBody");
        if (mBody) {
            mBody.innerHTML = (amcRes.schedules || []).length ? amcRes.schedules.map((m) => `
                <tr><td>${LavishUI.formatDate(m.due_date)}</td><td>${LavishUI.escapeHtml(m.customers?.users?.full_name || "—")}</td><td>${LavishUI.escapeHtml(m.lifts?.lift_name || "—")}</td><td>${LavishUI.escapeHtml(m.employees?.users?.full_name || "Unassigned")}</td><td><span class="status-pill ${m.status}">${m.status}</span></td><td>${m.status !== "Completed" ? `<button class="btn-lavish btn-lime btn-sm" onclick="AdminERP.completeMaintSchedule('${m.schedule_id}')">Complete</button>` : "Done"}</td></tr>
            `).join("") : `<tr><td colspan="6" class="empty-state">No preventive maintenance visits scheduled.</td></tr>`;
        }
        const trBody = document.getElementById("techReportsBody");
        if (trBody) {
            trBody.innerHTML = ext.techReports.length ? ext.techReports.map((r) => `
                <tr><td>${LavishUI.formatDate(r.created_at)}</td><td>${LavishUI.escapeHtml(r.employees?.users?.full_name || "—")}</td><td>${LavishUI.escapeHtml(r.services?.service_number || r.complaints?.complaint_number || "General")}</td><td style="max-width:240px;white-space:normal;">${LavishUI.escapeHtml(r.findings)}</td><td>${(r.parts_used || []).length} items</td><td>${r.report_pdf_url ? `<a href="${LavishUI.escapeHtml(r.report_pdf_url)}" target="_blank">View</a>` : "—"}</td></tr>
            `).join("") : `<tr><td colspan="6" class="empty-state">No technician reports submitted yet.</td></tr>`;
        }
        const enqBody = document.getElementById("enquiriesBody");
        if (enqBody) {
            enqBody.innerHTML = ext.enquiries.length ? ext.enquiries.map((q) => `
                <tr><td><strong>${LavishUI.escapeHtml(q.name)}</strong></td><td>${LavishUI.escapeHtml(q.email)}<br><small>${LavishUI.escapeHtml(q.phone || "")}</small></td><td>${LavishUI.escapeHtml(q.building_type || "—")} (${q.floors || "?"} floors)</td><td>${LavishUI.escapeHtml(q.lift_category || "—")}</td><td><span class="status-pill ${q.status}">${q.status}</span></td><td><button class="btn-lavish btn-outline btn-sm" onclick="AdminERP.markEnquiryQuoted('${q.enquiry_id}')">Mark Quoted</button></td></tr>
            `).join("") : `<tr><td colspan="6" class="empty-state">No enquiries recorded.</td></tr>`;
        }
        const fbBody = document.getElementById("feedbackBody");
        if (fbBody) {
            fbBody.innerHTML = ext.feedback.length ? ext.feedback.map((f) => `
                <tr><td>${LavishUI.escapeHtml(f.customers?.users?.full_name || "Customer")}</td><td>${"★".repeat(f.rating)} (${f.rating}/5)</td><td>${LavishUI.escapeHtml(f.comments || "—")}</td><td>${LavishUI.formatDate(f.created_at)}</td></tr>
            `).join("") : `<tr><td colspan="4" class="empty-state">No customer feedback yet.</td></tr>`;
        }
    }

    async function loadInventory() {
        const res = await LavishAPI.get("/api/admin/inventory");
        ext.inventory = res;
        const partOpts = `<option value="">Select Spare Part *</option>` + (res.parts || []).map((p) => `<option value="${p.part_id}">${LavishUI.escapeHtml(p.part_name)} (${p.available_quantity} ${p.unit})</option>`).join("");
        ["txnPartSelect", "poPartSelect"].forEach((id) => { const el = document.getElementById(id); if (el) el.innerHTML = partOpts; });
        const supOpts = `<option value="">Select Supplier *</option>` + (res.suppliers || []).map((s) => `<option value="${s.supplier_id}">${LavishUI.escapeHtml(s.name)}</option>`).join("");
        const poSup = document.getElementById("poSupplierSelect");
        if (poSup) poSup.innerHTML = supOpts;

        const pBody = document.getElementById("inventoryPartsBody");
        if (pBody) {
            pBody.innerHTML = (res.parts || []).length ? res.parts.map((p) => `
                <tr><td>${LavishUI.escapeHtml(p.part_code)}</td><td><strong>${LavishUI.escapeHtml(p.part_name)}</strong></td><td>${LavishUI.escapeHtml(p.category)}</td><td><span class="status-pill ${p.available_quantity <= p.minimum_stock ? "Emergency" : "Active"}">${p.available_quantity} ${LavishUI.escapeHtml(p.unit)}</span></td><td>${p.minimum_stock}</td><td>${fmtInr(p.selling_price)}</td><td>${LavishUI.escapeHtml(p.warehouse_location || "—")}</td></tr>
            `).join("") : `<tr><td colspan="7" class="empty-state">No spare parts added yet.</td></tr>`;
        }
        const txBody = document.getElementById("stockTxnsBody");
        if (txBody) {
            txBody.innerHTML = (res.transactions || []).length ? res.transactions.map((t) => `
                <tr><td>${LavishUI.formatDate(t.created_at)}</td><td>${LavishUI.escapeHtml(t.inventory?.part_name || "—")}</td><td><span class="status-pill ${t.txn_type === "Inward" ? "Active" : "Pending"}">${t.txn_type}</span></td><td>${t.quantity}</td><td>${t.prev_qty} &rarr; ${t.new_qty}</td><td>${LavishUI.escapeHtml(t.users?.full_name || "System")}</td></tr>
            `).join("") : `<tr><td colspan="6" class="empty-state">No stock movements recorded.</td></tr>`;
        }
        const sBody = document.getElementById("suppliersBody");
        if (sBody) {
            sBody.innerHTML = (res.suppliers || []).length ? res.suppliers.map((s) => `
                <tr><td><strong>${LavishUI.escapeHtml(s.name)}</strong></td><td>${LavishUI.escapeHtml(s.contact_name || "—")}</td><td>${LavishUI.escapeHtml(s.phone || "—")}</td><td>${LavishUI.escapeHtml(s.gst_number || "—")}</td></tr>
            `).join("") : `<tr><td colspan="4" class="empty-state">No suppliers added.</td></tr>`;
        }
        const poBody = document.getElementById("poListBody");
        if (poBody) {
            poBody.innerHTML = (res.purchaseOrders || []).length ? res.purchaseOrders.map((o) => `
                <tr><td><strong>${LavishUI.escapeHtml(o.po_number)}</strong></td><td>${LavishUI.escapeHtml(o.suppliers?.name || "—")}</td><td>${fmtInr(o.total_cost)}</td><td><span class="status-pill ${o.status}">${o.status}</span></td><td>${o.status !== "Received" ? `<button class="btn-lavish btn-lime btn-sm" onclick="AdminERP.receivePo('${o.po_id}')">Receive Stock</button>` : "Received"}</td></tr>
            `).join("") : `<tr><td colspan="5" class="empty-state">No purchase orders created.</td></tr>`;
        }
        const mrBody = document.getElementById("adminMrBody");
        if (mrBody) {
            mrBody.innerHTML = (res.materialRequests || []).length ? res.materialRequests.map((m) => `
                <tr><td>${LavishUI.escapeHtml(m.mr_number)}</td><td>${LavishUI.escapeHtml(m.employees?.users?.full_name || "—")}</td><td>${LavishUI.escapeHtml(m.inventory?.part_name || "—")}</td><td>${m.quantity} / ${m.inventory?.available_quantity ?? "?"}</td><td><span class="status-pill ${m.status}">${m.status}</span></td><td>${m.status === "Pending" ? `<button class="btn-lavish btn-lime btn-sm" onclick="AdminERP.decideMr('${m.request_id}','Issued')">Issue Stock</button> <button class="btn-lavish btn-silver btn-sm" onclick="AdminERP.decideMr('${m.request_id}','Rejected')">Reject</button>` : "Done"}</td></tr>
            `).join("") : `<tr><td colspan="6" class="empty-state">No technician material requests.</td></tr>`;
        }
    }

    async function loadCommunicationAndPerms() {
        const [annRes, chatRes] = await Promise.all([
            LavishAPI.get("/api/admin/announcements"),
            LavishAPI.get("/api/admin/support-messages")
        ]);
        ext.announcements = annRes.announcements || [];
        ext.supportMessages = chatRes.messages || [];

        const feed = document.getElementById("announcementsFeed");
        if (feed) {
            feed.innerHTML = ext.announcements.length ? ext.announcements.map((a) => `
                <div style="padding:12px 14px;border:1px solid var(--d-border);border-radius:10px;margin-bottom:8px;">
                    <div style="display:flex;justify-content:space-between;"><strong>${LavishUI.escapeHtml(a.title)}</strong><span class="status-pill">${a.target_audience} &middot; ${a.priority}</span></div>
                    <p style="font-size:0.86rem;margin-top:6px;">${LavishUI.escapeHtml(a.body)}</p>
                </div>
            `).join("") : `<div class="empty-state">No active announcements.</div>`;
        }
        renderAdminChatThread();

        const emailList = document.getElementById("emailTemplatesList");
        if (emailList) {
            const templates = [
                ["confirm.html", "Supabase Auth", "Customer Email Verification & 6-Digit OTP"],
                ["reset.html", "Supabase Auth", "Password Recovery Link & Code"],
                ["email-change.html", "Supabase Auth", "Email Change Confirmation"],
                ["invitation.html", "Supabase Auth", "Enterprise User Invitation"],
                ["welcome.html", "Nodemailer SMTP", "Verified Customer Welcome"],
                ["employee-invitation.html", "Nodemailer SMTP", "Employee Portal Invitation"],
                ["admin-invitation.html", "Nodemailer SMTP", "Administrator Access Notification"],
                ["password-changed.html", "Nodemailer SMTP", "Password Change Security Notice"],
                ["leave-submitted.html / leave-approved.html / leave-rejected.html", "Nodemailer SMTP", "Leave Workflow Notifications"],
                ["payslip-available.html", "Nodemailer SMTP", "Salary Slip Notice (Protected Portal Link)"],
                ["invoice-generated.html / payment-confirmation.html / amc-renewal.html", "Nodemailer SMTP", "Billing & AMC Renewal Alerts"]
            ];
            emailList.innerHTML = templates.map(([t, ch, p]) => `<tr><td><code>emails/${t}</code></td><td>${ch}</td><td>${p}</td></tr>`).join("");
        }

        if (global.LavishAuth && LavishAuth.hasPermission("security", "Manage")) {
            try {
                const permRes = await LavishAPI.get("/api/admin/permissions");
                ext.permissionsMatrix = permRes;
                const body = document.getElementById("permissionsMatrixBody");
                if (body) {
                    body.innerHTML = (permRes.rolePermissions || []).slice(0, 80).map((rp) => `
                        <tr>
                            <td>${LavishUI.escapeHtml(rp.role_name)}</td>
                            <td>${LavishUI.escapeHtml(rp.module_key)}</td>
                            <td>${LavishUI.escapeHtml(rp.action_key)}</td>
                            <td><input type="checkbox" ${rp.allowed ? "checked" : ""} ${rp.role_name === "Super Administrator" ? "disabled" : ""} onchange="AdminERP.togglePerm('${rp.role_name}','${rp.module_key}','${rp.action_key}',this.checked)"></td>
                        </tr>
                    `).join("");
                }
            } catch {}
        } else {
            const pBody = document.getElementById("permissionsMatrixBody");
            if (pBody) pBody.innerHTML = `<tr><td colspan="4" class="empty-state">Super Administrator permission required to modify RBAC policies.</td></tr>`;
        }
    }

    function renderAdminChatThread() {
        const custId = document.getElementById("adminChatCustSelect")?.value || "";
        const box = document.getElementById("adminChatThreadBox");
        if (!box) return;
        const rows = custId ? ext.supportMessages.filter((m) => m.customer_id === custId) : ext.supportMessages.slice(-25);
        box.innerHTML = rows.length ? rows.map((m) => `
            <div style="padding:8px 10px;border-radius:8px;margin-bottom:8px;border:1px solid var(--d-border);background:${m.sender_role === "Customer" ? "var(--d-surface-alt)" : "rgba(37,99,235,0.08)"};">
                <small style="font-weight:600;">${LavishUI.escapeHtml(m.users?.full_name || m.sender_role)} (${m.sender_role})</small>
                <p style="margin:4px 0 0;font-size:0.84rem;">${LavishUI.escapeHtml(m.message)}</p>
            </div>
        `).join("") : `<div class="empty-state">No support messages in this conversation.</div>`;
    }

    function renderFinancialAndMisc() {
        const st = global._adminState || {};
        const k = (st.overview && st.overview.kpis) || {};
        const finGrid = document.getElementById("financialSummaryGrid");
        if (finGrid) {
            finGrid.innerHTML = `
                <div class="kpi-card"><span>Verified Revenue</span><strong>${fmtInr(k.totalRevenue || 0)}</strong></div>
                <div class="kpi-card"><span>Outstanding Receivables</span><strong>${fmtInr(k.outstandingPayments || 0)}</strong></div>
                <div class="kpi-card"><span>Approved Expenses</span><strong>${fmtInr(k.monthlyExpenses || 0)}</strong></div>
                <div class="kpi-card"><span>Payroll Outflow</span><strong>${fmtInr(k.payrollExpenses || 0)}</strong></div>
            `;
        }

        const empLeaderboard = document.getElementById("perfLeaderboardBody");
        const perfRows = (st.report && st.report.employeePerformance) || [];
        if (empLeaderboard) {
            empLeaderboard.innerHTML = perfRows.length ? perfRows.map((p) => `
                <tr><td>${LavishUI.escapeHtml(p.employee_code)}</td><td>${LavishUI.escapeHtml(p.name)}</td><td>${LavishUI.escapeHtml(p.department)}</td><td>${p.rating ?? "—"}</td><td>${p.completedServices}/${p.totalServices}</td><td>${p.resolvedComplaints}/${p.totalComplaints}</td></tr>
            `).join("") : `<tr><td colspan="6" class="empty-state">No performance metrics available.</td></tr>`;
        }

        const cfgBody = document.getElementById("customConfigsBody");
        if (cfgBody) {
            const customQ = (st.quotations || []).filter((q) => q.requirements && q.requirements.configuration);
            cfgBody.innerHTML = customQ.length ? customQ.map((q) => `
                <tr><td>${LavishUI.escapeHtml(q.lift_models?.model_name || "Custom")}</td><td>${LavishUI.escapeHtml(q.requester_name || "—")}</td><td style="max-width:260px;white-space:normal;font-size:0.75rem;">${LavishUI.escapeHtml(JSON.stringify(q.requirements.configuration))}</td><td>${q.quoted_amount ? fmtInr(q.quoted_amount) : "Pending Quote"}</td><td><span class="status-pill ${q.quotation_status}">${q.quotation_status}</span></td></tr>
            `).join("") : `<tr><td colspan="5" class="empty-state">No saved 3D custom quotation configs yet.</td></tr>`;
        }

        const pCard = document.getElementById("adminProfileCard");
        if (pCard && st.user) {
            pCard.innerHTML = `
                <div class="form-grid-2">
                    <div><small>Full Name</small><p><strong>${LavishUI.escapeHtml(st.user.full_name)}</strong></p></div>
                    <div><small>Email</small><p><strong>${LavishUI.escapeHtml(st.user.email)}</strong></p></div>
                    <div><small>Role</small><p><span class="status-pill Active">${LavishUI.escapeHtml(st.user.role)}</span></p></div>
                    <div><small>Last Login (IST)</small><p>${st.user.last_login ? new Date(st.user.last_login).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) : "Current Session"}</p></div>
                </div>
            `;
        }
    }

    function buildReportData(moduleKey) {
        const st = global._adminState || {};
        const att = (ext.attendanceLive && ext.attendanceLive.attendance) || [];
        switch (moduleKey) {
            case "employees":
                return { title: "Employee Master Report", headers: ["Code", "Name", "Department", "Designation", "Joining Date", "Status"], rows: (st.employees || []).map((e) => [e.employee_code, e.users?.full_name || "—", e.department, e.designation, e.joining_date, e.employee_status]) };
            case "daily_att":
            case "monthly_att":
                return { title: moduleKey === "daily_att" ? "Daily Attendance Report" : "Monthly Attendance Report", headers: ["Date", "Employee", "Check In", "Check Out", "Hours", "OT", "Status"], rows: att.map((a) => [a.attendance_date, a.employees?.users?.full_name || "—", a.check_in || "—", a.check_out || "—", a.net_working_hours ?? a.working_hours ?? 0, a.overtime_hours || 0, a.attendance_status]) };
            case "working_hours":
            case "overtime":
                return { title: moduleKey === "overtime" ? "Overtime Report" : "Working Hours Report", headers: ["Date", "Employee", "Gross Hrs", "Break Min", "Net Hrs", "Overtime Hrs"], rows: att.map((a) => [a.attendance_date, a.employees?.users?.full_name || "—", a.gross_hours ?? a.working_hours ?? 0, a.break_minutes || 0, a.net_working_hours ?? a.working_hours ?? 0, a.overtime_hours || 0]) };
            case "leave_balances":
                return { title: "Leave Applications Report", headers: ["Employee", "Type", "Start", "End", "Days", "Status"], rows: ext.leaves.map((l) => [l.employees?.users?.full_name || "—", l.leave_types?.name || "—", l.start_date, l.end_date, l.days_count, l.status]) };
            case "payroll":
                return { title: "Payroll Summary Report", headers: ["Period", "Employee", "Present", "OT Hrs", "Gross", "Deductions", "Net Pay", "Status"], rows: ext.payroll.map((p) => [`${p.pay_month}/${p.pay_year}`, p.employees?.users?.full_name || "—", p.present_days, p.overtime_hours, p.gross_pay, p.statutory_deductions, p.net_pay, p.payroll_status]) };
            case "customers":
                return { title: "Customer Directory Report", headers: ["Code", "Name", "Building", "Email", "AMC Status"], rows: (st.customers || []).map((c) => [c.customer_code, c.users?.full_name || "—", c.building_name || "—", c.users?.email || "—", `${c.amc_plan} (${c.amc_status})`]) };
            case "installations":
                return { title: "Elevator Installations Report", headers: ["Lift", "Customer", "Stage", "Progress %", "Target Handover", "Status"], rows: ext.installations.map((i) => [i.lifts?.lift_name || "—", i.customers?.users?.full_name || "—", `${i.current_stage}/14: ${i.stage_name}`, `${i.progress_pct}%`, i.target_handover || "—", i.status]) };
            case "services":
                return { title: "Service Performance Report", headers: ["Ref", "Type", "Customer", "Technician", "Status"], rows: (st.services || []).map((s) => [s.service_number, s.service_type, s.customers?.users?.full_name || s.requester_name || "—", s.employees?.users?.full_name || "Unassigned", s.service_status]) };
            case "complaints":
                return { title: "Complaints Report", headers: ["Ref", "Customer", "Title", "Priority", "Status"], rows: (st.complaints || []).map((c) => [c.complaint_number, c.customers?.users?.full_name || "—", c.complaint_title, c.priority, c.complaint_status]) };
            case "amc_expiry":
                return { title: "AMC Contracts & Expiry Report", headers: ["AMC #", "Customer", "Type", "Value", "Expiry Date", "Status"], rows: (ext.amc.contracts || []).map((a) => [a.amc_number, a.customers?.users?.full_name || "—", a.contract_type, a.contract_value, a.expiry_date, a.status]) };
            case "inventory":
                return { title: "Inventory Stock Report", headers: ["Code", "Part Name", "Category", "Available", "Min Stock", "Sell Price"], rows: (ext.inventory.parts || []).map((p) => [p.part_code, p.part_name, p.category, `${p.available_quantity} ${p.unit}`, p.minimum_stock, p.selling_price]) };
            case "payments":
                return { title: "Payment Collection Report", headers: ["Ref", "Invoice", "Amount", "Method", "Status", "Date"], rows: (st.payments || []).map((p) => [p.transaction_reference || p.payment_id, p.invoices?.invoice_number || "—", p.amount, p.payment_method, p.payment_status, p.verified_at || p.created_at]) };
            case "outstanding":
                return { title: "Outstanding Payments Report", headers: ["Invoice #", "Customer", "Total Amount", "Due Date", "Status"], rows: (st.invoices || []).filter((i) => i.payment_status !== "Paid").map((i) => [i.invoice_number, i.customers?.users?.full_name || "—", i.total_amount, i.due_date, i.payment_status]) };
            case "revenue":
                return { title: "Revenue Invoices Report", headers: ["Invoice #", "Type", "Customer", "Total", "Status", "Due Date"], rows: (st.invoices || []).map((i) => [i.invoice_number, i.invoice_type, i.customers?.users?.full_name || "—", i.total_amount, i.payment_status, i.due_date]) };
            case "expenses":
                return { title: "Expenses Report", headers: ["Ref", "Title", "Category", "Amount", "Date", "Status"], rows: ext.expenses.map((x) => [x.expense_number, x.title, x.category, x.amount, x.expense_date, x.status]) };
            case "activity_logs":
                return { title: "Audit Activity Log Report", headers: ["Time", "Actor", "Action", "Entity"], rows: (st.logs || []).map((l) => [l.created_at, l.users?.full_name || "System", l.action, l.entity_type]) };
            default:
                return { title: "Enterprise Report", headers: ["Info"], rows: [] };
        }
    }

    async function loadExtended() {
        await Promise.all([
            loadOrgMeta(),
            loadAttendanceLive(),
            loadLeavesAndPayroll(),
            loadInstallationsAndAmc(),
            loadInventory(),
            loadCommunicationAndPerms()
        ]);
        renderFinancialAndMisc();
    }

    function bindForms() {
        // Initialize Payroll Month/Year selector
        const pm = document.getElementById("payMonth");
        const py = document.getElementById("payYear");
        if (pm && !pm.options.length) {
            const now = new Date();
            for (let m = 1; m <= 12; m++) {
                pm.innerHTML += `<option value="${m}" ${m === now.getMonth() + 1 ? "selected" : ""}>Month ${String(m).padStart(2, "0")}</option>`;
            }
            if (py) py.value = now.getFullYear();
        }

        const bind = (id, handler) => {
            const el = document.getElementById(id);
            if (el) el.addEventListener("submit", handler);
        };

        bind("createDeptForm", async (e) => {
            e.preventDefault();
            await LavishAPI.post("/api/admin/departments", { name: document.getElementById("deptNameInput").value, code: document.getElementById("deptCodeInput").value });
            e.target.reset();
            LavishUI.toast("Department added.", "success");
            loadOrgMeta();
        });
        bind("createDesigForm", async (e) => {
            e.preventDefault();
            await LavishAPI.post("/api/admin/designations", { title: document.getElementById("desigTitleInput").value, level_rank: document.getElementById("desigRankInput").value });
            e.target.reset();
            LavishUI.toast("Designation added.", "success");
            loadOrgMeta();
        });
        bind("createHolidayForm", async (e) => {
            e.preventDefault();
            await LavishAPI.post("/api/admin/holidays", { holiday_date: document.getElementById("holDate").value, title: document.getElementById("holTitle").value, holiday_type: document.getElementById("holType").value });
            e.target.reset();
            LavishUI.toast("Holiday added.", "success");
            loadOrgMeta();
        });
        bind("manualAttForm", async (e) => {
            e.preventDefault();
            await LavishAPI.post("/api/admin/attendance/manual", {
                employee_id: document.getElementById("manAttEmp").value,
                attendance_date: document.getElementById("manAttDate").value,
                attendance_status: document.getElementById("manAttStatus").value,
                working_hours: document.getElementById("manAttHours").value || undefined,
                reason: document.getElementById("manAttReason").value.trim()
            });
            e.target.reset();
            LavishUI.toast("Authorized attendance recorded & audited.", "success");
            loadAttendanceLive();
        });
        bind("createShiftForm", async (e) => {
            e.preventDefault();
            await LavishAPI.post("/api/admin/shifts", {
                shift_name: document.getElementById("shName").value,
                shift_type: document.getElementById("shType").value,
                start_time: document.getElementById("shStart").value,
                end_time: document.getElementById("shEnd").value,
                grace_minutes: document.getElementById("shGrace").value,
                break_minutes: document.getElementById("shBreak").value,
                min_full_day_hours: document.getElementById("shFullHrs").value
            });
            e.target.reset();
            LavishUI.toast("Shift saved.", "success");
            loadAttendanceLive();
        });
        bind("createLocationForm", async (e) => {
            e.preventDefault();
            await LavishAPI.post("/api/admin/work-locations", {
                location_name: document.getElementById("wlName").value,
                location_type: document.getElementById("wlType").value,
                latitude: document.getElementById("wlLat").value,
                longitude: document.getElementById("wlLng").value,
                allowed_radius: document.getElementById("wlRadius").value,
                address: document.getElementById("wlAddr").value
            });
            e.target.reset();
            LavishUI.toast("Geofence work location saved.", "success");
            loadAttendanceLive();
        });
        bind("generatePayrollForm", async (e) => {
            e.preventDefault();
            const res = await LavishAPI.post("/api/admin/payroll/generate", { pay_month: document.getElementById("payMonth").value, pay_year: document.getElementById("payYear").value });
            LavishUI.toast(`Generated ${res.count} monthly payroll draft(s).`, "success");
            loadLeavesAndPayroll();
        });
        bind("perfReviewForm", async (e) => {
            e.preventDefault();
            await LavishAPI.post("/api/admin/employees/performance", {
                employee_id: document.getElementById("perfEmpSelect").value,
                period_label: document.getElementById("perfPeriod").value,
                tasks_completed: document.getElementById("perfTasks").value,
                customer_rating: document.getElementById("perfRating").value,
                remarks: document.getElementById("perfRemarks").value
            });
            e.target.reset();
            LavishUI.toast("Performance review saved.", "success");
        });
        bind("createInstallForm", async (e) => {
            e.preventDefault();
            await LavishAPI.post("/api/admin/installations", {
                lift_id: document.getElementById("instLiftSelect").value,
                customer_id: document.getElementById("instCustomerSelect").value,
                lead_engineer_id: document.getElementById("instLeadSelect").value || null,
                target_handover: document.getElementById("instHandoverDate").value || null,
                notes: document.getElementById("instNotes").value
            });
            e.target.reset();
            LavishUI.toast("14-stage installation initialized.", "success");
            loadInstallationsAndAmc();
        });
        bind("createAmcForm", async (e) => {
            e.preventDefault();
            await LavishAPI.post("/api/admin/amc", {
                customer_id: document.getElementById("amcCust").value,
                lift_id: document.getElementById("amcLift").value || null,
                assigned_technician: document.getElementById("amcTech").value || null,
                contract_type: document.getElementById("amcType").value,
                start_date: document.getElementById("amcStart").value,
                expiry_date: document.getElementById("amcExpiry").value,
                contract_value: document.getElementById("amcValue").value
            });
            e.target.reset();
            LavishUI.toast("AMC contract activated.", "success");
            loadInstallationsAndAmc();
        });
        bind("upsertPartForm", async (e) => {
            e.preventDefault();
            await LavishAPI.post("/api/admin/inventory/parts", {
                part_name: document.getElementById("partName").value,
                category: document.getElementById("partCat").value,
                available_quantity: document.getElementById("partQty").value,
                minimum_stock: document.getElementById("partMin").value,
                purchase_price: document.getElementById("partBuy").value,
                selling_price: document.getElementById("partSell").value,
                warehouse_location: document.getElementById("partLoc").value
            });
            e.target.reset();
            LavishUI.toast("Spare part added.", "success");
            loadInventory();
        });
        bind("stockTxnForm", async (e) => {
            e.preventDefault();
            await LavishAPI.post("/api/admin/inventory/transactions", {
                part_id: document.getElementById("txnPartSelect").value,
                txn_type: document.getElementById("txnTypeSelect").value,
                quantity: Number(document.getElementById("txnQtyInput").value)
            });
            e.target.reset();
            LavishUI.toast("Stock transaction applied.", "success");
            loadInventory();
        });
        bind("createSupplierForm", async (e) => {
            e.preventDefault();
            await LavishAPI.post("/api/admin/inventory/suppliers", { name: document.getElementById("supName").value, contact_name: document.getElementById("supContact").value, phone: document.getElementById("supPhone").value });
            e.target.reset();
            LavishUI.toast("Supplier added.", "success");
            loadInventory();
        });
        bind("createPoForm", async (e) => {
            e.preventDefault();
            const partId = document.getElementById("poPartSelect").value;
            const qty = Number(document.getElementById("poQtyInput").value);
            const part = (ext.inventory.parts || []).find((p) => p.part_id === partId);
            await LavishAPI.post("/api/admin/inventory/purchase-orders", {
                supplier_id: document.getElementById("poSupplierSelect").value,
                items: [{ part_id: partId, quantity: qty, unit_price: part ? part.purchase_price : 0 }],
                total_cost: qty * Number((part && part.purchase_price) || 0)
            });
            e.target.reset();
            LavishUI.toast("Purchase order issued.", "success");
            loadInventory();
        });
        bind("adminExpenseForm", async (e) => {
            e.preventDefault();
            await LavishAPI.post("/api/admin/expenses", { title: document.getElementById("expTitle").value, category: document.getElementById("expCat").value, amount: document.getElementById("expAmount").value });
            e.target.reset();
            LavishUI.toast("Expense logged.", "success");
            loadLeavesAndPayroll();
        });
        bind("createAnnouncementForm", async (e) => {
            e.preventDefault();
            await LavishAPI.post("/api/admin/announcements", {
                title: document.getElementById("annTitle").value,
                target_audience: document.getElementById("annAudience").value,
                priority: document.getElementById("annPriority").value,
                body: document.getElementById("annBody").value,
                send_email: Boolean(document.getElementById("annSendEmail").checked)
            });
            e.target.reset();
            LavishUI.toast("Announcement published.", "success");
            loadCommunicationAndPerms();
        });
        bind("adminChatReplyForm", async (e) => {
            e.preventDefault();
            const cid = document.getElementById("adminChatCustSelect").value;
            if (!cid) return LavishUI.toast("Select a customer conversation first.", "error");
            await LavishAPI.post("/api/admin/support-messages", { customer_id: cid, message: document.getElementById("adminChatInput").value });
            document.getElementById("adminChatInput").value = "";
            loadCommunicationAndPerms();
        });

        const chatSel = document.getElementById("adminChatCustSelect");
        if (chatSel) chatSel.addEventListener("change", renderAdminChatThread);

        const refreshAttBtn = document.getElementById("btnRefreshLiveAtt");
        if (refreshAttBtn) refreshAttBtn.addEventListener("click", loadAttendanceLive);

        const recBtn = document.getElementById("btnShowTechRec");
        if (recBtn) {
            recBtn.addEventListener("click", async () => {
                const res = await LavishAPI.get("/api/admin/technicians/recommend");
                const box = document.getElementById("techRecommendBanner");
                box.style.display = "block";
                box.className = "banner-advisory";
                box.innerHTML = `<strong>Recommended Field Specialists (Lowest Open Workload):</strong> ` +
                    (res.technicians || []).slice(0, 5).map((t) => `${LavishUI.escapeHtml(t.name)} (${t.designation} · Open Tasks: ${t.activeWorkload})`).join(" | ");
            });
        }

        const amcCheckBtn = document.getElementById("btnCheckAmcRenewals");
        if (amcCheckBtn) {
            amcCheckBtn.addEventListener("click", async () => {
                const res = await LavishAPI.post("/api/admin/amc/check-renewals", {});
                LavishUI.toast(`AMC Renewal scan complete (${(res.remindersSent || []).length} reminder(s) dispatched).`, "success");
                loadInstallationsAndAmc();
            });
        }

        // Upgrade Export PDF / CSV to export ANY of the 18 report modules cleanly
        const csvBtn = document.getElementById("btnExportCSV");
        if (csvBtn) {
            csvBtn.onclick = () => {
                const key = document.getElementById("reportModuleSelect")?.value || "employees";
                const r = buildReportData(key);
                LavishUI.exportCSV(`lavish-${key}.csv`, r.headers, r.rows);
            };
        }
        const pdfBtn = document.getElementById("btnExportPDF");
        if (pdfBtn) {
            pdfBtn.onclick = () => {
                const key = document.getElementById("reportModuleSelect")?.value || "employees";
                const r = buildReportData(key);
                LavishERP.exportBrandedReportPDF({
                    title: r.title,
                    dateRangeText: `${document.getElementById("repStart")?.value || "Start"} to ${document.getElementById("repEnd")?.value || "Today"}`,
                    filterText: `Module: ${key}`,
                    headers: r.headers,
                    rows: r.rows,
                    totalsText: `Total Records: ${r.rows.length}`
                });
            };
        }
        const payPdfBtn = document.getElementById("btnPrintPayrollReport");
        if (payPdfBtn) {
            payPdfBtn.onclick = () => {
                const r = buildReportData("payroll");
                LavishERP.exportBrandedReportPDF({ title: r.title, dateRangeText: "Current Cycle", filterText: "Payroll", headers: r.headers, rows: r.rows, totalsText: `Total Records: ${r.rows.length}` });
            };
        }
    }

    global.AdminERP = {
        loadExtended,
        loadAttendanceLive,
        onSectionActivated: (name) => {
            if (name === "financial-reports" || name === "performance" || name === "custom-configs" || name === "profile") {
                renderFinancialAndMisc();
            }
        },
        openEmployeeDetail: async (empId) => {
            const res = await LavishAPI.get(`/api/admin/employees/${empId}/detail`);
            const emp = res.employee;
            const st = res.salaryStructure || {};
            document.getElementById("erpModalTitle").textContent = `${emp.employee_code} — ${emp.users?.full_name || "Employee"}`;
            document.getElementById("erpModalBody").innerHTML = `
                <div class="form-grid-2" style="margin-bottom:16px;font-size:0.86rem;">
                    <div><strong>Department:</strong> ${LavishUI.escapeHtml(emp.department)}</div>
                    <div><strong>Designation:</strong> ${LavishUI.escapeHtml(emp.designation)}</div>
                    <div><strong>Status:</strong> <span class="status-pill ${emp.employee_status}">${emp.employee_status}</span></div>
                    <div><strong>Joined:</strong> ${LavishUI.formatDate(emp.joining_date)}</div>
                    <div><strong>Assigned Lifts:</strong> ${(res.assignedWork?.lifts || []).length}</div>
                    <div><strong>Recent Attendance Rows:</strong> ${(res.attendance || []).length}</div>
                </div>
                <form id="modalSalaryStructForm">
                    <h4 style="margin-bottom:10px;">Salary Structure Configuration</h4>
                    <div class="form-grid-3">
                        <input type="number" id="msBasic" class="form-control" placeholder="Basic INR" value="${st.basic_salary ?? emp.salary ?? 0}">
                        <input type="number" id="msHra" class="form-control" placeholder="HRA INR" value="${st.hra ?? 0}">
                        <input type="number" id="msTravel" class="form-control" placeholder="Travel Allowance" value="${st.travel_allowance ?? 0}">
                        <input type="number" id="msMedical" class="form-control" placeholder="Medical Allowance" value="${st.medical_allowance ?? 0}">
                        <input type="number" id="msOt" class="form-control" placeholder="OT Rate/Hr" value="${st.overtime_rate_hr ?? 0}">
                        <button type="submit" class="btn-lavish btn-lime">Save Structure</button>
                    </div>
                </form>
            `;
            document.getElementById("modalSalaryStructForm").addEventListener("submit", async (e) => {
                e.preventDefault();
                await LavishAPI.put(`/api/admin/payroll/structures/${empId}`, {
                    basic_salary: document.getElementById("msBasic").value,
                    hra: document.getElementById("msHra").value,
                    travel_allowance: document.getElementById("msTravel").value,
                    medical_allowance: document.getElementById("msMedical").value,
                    overtime_rate_hr: document.getElementById("msOt").value
                });
                LavishUI.toast("Salary structure updated.", "success");
                LavishERP.closeModal("erpGenericModal");
            });
            LavishERP.openModal("erpGenericModal");
        },
        openEditAttendance: (attId) => {
            const rec = (ext.attendanceLive?.attendance || []).find((a) => a.attendance_id === attId);
            if (!rec) return;
            document.getElementById("erpModalTitle").textContent = `Audit Attendance Modification — ${rec.attendance_date}`;
            document.getElementById("erpModalBody").innerHTML = `
                <form id="auditEditAttForm" class="form-grid-2">
                    <div><label>Status</label><select id="auditAttSt" class="form-control">${["Present", "Late", "Half Day", "On Leave", "Work From Home", "Field Duty", "Absent", "Overtime"].map((s) => `<option value="${s}" ${rec.attendance_status === s ? "selected" : ""}>${s}</option>`).join("")}</select></div>
                    <div><label>Approval</label><select id="auditAttAppr" class="form-control">${["Approved", "Pending", "Rejected"].map((s) => `<option value="${s}" ${rec.approval_status === s ? "selected" : ""}>${s}</option>`).join("")}</select></div>
                    <div><label>Net Hours</label><input type="number" step="0.5" id="auditAttHrs" class="form-control" value="${rec.net_working_hours ?? rec.working_hours ?? 0}"></div>
                    <div><label>Overtime Hours</label><input type="number" step="0.5" id="auditAttOt" class="form-control" value="${rec.overtime_hours ?? 0}"></div>
                    <div style="grid-column:1/-1;"><label>Mandatory Modification Reason *</label><input type="text" id="auditAttReason" class="form-control" required placeholder="Audit log requires reason"></div>
                    <div><button type="submit" class="btn-lavish btn-lime">Apply Audited Change</button></div>
                </form>
            `;
            document.getElementById("auditEditAttForm").addEventListener("submit", async (e) => {
                e.preventDefault();
                await LavishAPI.patch(`/api/admin/attendance/${attId}`, {
                    attendance_status: document.getElementById("auditAttSt").value,
                    approval_status: document.getElementById("auditAttAppr").value,
                    working_hours: document.getElementById("auditAttHrs").value,
                    overtime_hours: document.getElementById("auditAttOt").value,
                    reason: document.getElementById("auditAttReason").value.trim()
                });
                LavishUI.toast("Attendance updated & logged to audit history.", "success");
                LavishERP.closeModal("erpGenericModal");
                loadAttendanceLive();
            });
            LavishERP.openModal("erpGenericModal");
        },
        reviewCorrection: async (id, status) => {
            const reviewer_remarks = window.prompt(`Remarks for ${status}:`) || "";
            await LavishAPI.patch(`/api/admin/attendance/corrections/${id}`, { status, reviewer_remarks });
            LavishUI.toast(`Correction ${status.toLowerCase()}.`, "success");
            loadAttendanceLive();
        },
        deleteHoliday: async (id) => {
            await LavishAPI.del(`/api/admin/holidays/${id}`);
            loadOrgMeta();
        },
        decideLeave: async (id, status) => {
            const reviewer_remarks = window.prompt(`Remarks for ${status}:`) || "";
            await LavishAPI.patch(`/api/admin/leaves/${id}`, { status, reviewer_remarks });
            LavishUI.toast(`Leave request ${status.toLowerCase()}.`, "success");
            await Promise.all([loadLeavesAndPayroll(), loadAttendanceLive()]);
        },
        setPayrollStatus: async (id, payroll_status) => {
            await LavishAPI.patch(`/api/admin/payroll/${id}/status`, { payroll_status });
            LavishUI.toast(`Payroll marked ${payroll_status}.`, "success");
            loadLeavesAndPayroll();
        },
        decideExpense: async (id, status) => {
            await LavishAPI.patch(`/api/admin/expenses/${id}`, { status });
            LavishUI.toast(`Expense ${status.toLowerCase()}.`, "success");
            loadLeavesAndPayroll();
        },
        updateInstallStage: async (id) => {
            try {
                await LavishAPI.patch(`/api/admin/installations/${id}/stage`, {
                    stage_number: document.getElementById(`inst-st-${id}`).value,
                    safety_inspection_doc: document.getElementById(`inst-doc-${id}`).value.trim() || null,
                    notes: document.getElementById(`inst-note-${id}`).value.trim() || null
                });
                LavishUI.toast("Installation timeline updated.", "success");
                loadInstallationsAndAmc();
            } catch (err) { LavishUI.toast(err.message, "error"); }
        },
        completeMaintSchedule: async (id) => {
            await LavishAPI.patch(`/api/admin/maintenance-schedules/${id}`, { status: "Completed" });
            LavishUI.toast("Preventive maintenance completed.", "success");
            loadInstallationsAndAmc();
        },
        markEnquiryQuoted: async (id) => {
            await LavishAPI.patch(`/api/admin/enquiries/${id}`, { status: "Quoted" });
            loadInstallationsAndAmc();
        },
        receivePo: async (id) => {
            await LavishAPI.post(`/api/admin/inventory/purchase-orders/${id}/receive`, {});
            LavishUI.toast("Purchase order received & stock updated atomically.", "success");
            loadInventory();
        },
        decideMr: async (id, status) => {
            try {
                await LavishAPI.patch(`/api/admin/inventory/material-requests/${id}`, { status });
                LavishUI.toast(`Material request ${status.toLowerCase()}.`, "success");
                loadInventory();
            } catch (err) { LavishUI.toast(err.message, "error"); }
        },
        togglePerm: async (role_name, module_key, action_key, allowed) => {
            await LavishAPI.put("/api/admin/permissions", { role_name, module_key, action_key, allowed });
            LavishUI.toast("Permission matrix updated.", "success");
        },
        printInvoice: (invoiceId) => {
            const inv = (global._adminState?.invoices || []).find((i) => i.invoice_id === invoiceId);
            if (!inv) return;
            LavishERP.exportBrandedReportPDF({
                title: `Tax Invoice ${inv.invoice_number}`,
                dateRangeText: `Due: ${inv.due_date}`,
                filterText: `Status: ${inv.payment_status}`,
                headers: ["Description", "Type", "Base (INR)", "Tax (INR)", "Discount", "Total"],
                rows: [[inv.description || inv.invoice_type, inv.invoice_type, fmtInr(inv.amount), fmtInr(inv.tax_amount), fmtInr(inv.discount_amount || 0), fmtInr(inv.total_amount)]],
                totalsText: `Net Payable: ${fmtInr(inv.total_amount)}`
            });
        }
    };

    document.addEventListener("DOMContentLoaded", bindForms);
})(window);
