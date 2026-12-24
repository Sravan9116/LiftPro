/**
 * LAVISH Administrator Enterprise Dashboard Controller (admin.js)
 */
(function (global) {
    let state = {
        customers: [],
        employees: [],
        lifts: [],
        models: [],
        quotations: [],
        complaints: [],
        services: [],
        attendance: [],
        invoices: [],
        payments: [],
        report: null,
        contactMessages: [],
        logs: []
    };

    function switchSection(name) {
        document.querySelectorAll("#adminMenu button[data-section]").forEach(b => {
            b.classList.toggle("active", b.getAttribute("data-section") === name);
        });
        document.querySelectorAll(".dash-section").forEach(sec => {
            sec.classList.toggle("active", sec.id === `sec-${name}`);
        });
        const titles = {
            overview: "Administrator Overview",
            customers: "Customer Management",
            employees: "Employee Management",
            lifts: "Lift Management",
            models: "Elevator Model Management",
            quotations: "Quotation Management",
            complaints: "Complaint Management",
            services: "Service Management",
            attendance: "Attendance Logs",
            invoices: "Invoice Management",
            payments: "Payment Management",
            reports: "Reports & Analytics",
            notifications: "Notifications & Inbox",
            settings: "Company Settings & Activity Log"
        };
        document.getElementById("pageTitle").textContent = titles[name] || "Administrator";
        const sidebar = document.getElementById("adminSidebar");
        if (sidebar) sidebar.classList.remove("open");
        if (name === "overview" || name === "reports") {
            requestAnimationFrame(() => renderCharts());
        }
    }

    function renderCharts() {
        const k = state.overviewKpis || {};
        LavishUI.drawBarChart("chartAdminOps", [
            { label: "Customers", value: k.totalCustomers || 0, color: "#102A43" },
            { label: "Staff", value: k.totalEmployees || 0, color: "#343D46" },
            { label: "Active Lifts", value: k.activeLifts || 0, color: "#00B8D9" },
            { label: "Complaints", value: k.pendingComplaints || 0, color: "#C81E1E" },
            { label: "Services", value: k.ongoingServices || 0, color: "#B87345" }
        ]);
        const inactiveLifts = Math.max(0, (k.totalLifts || 0) - (k.activeLifts || 0));
        LavishUI.drawDonutChart("chartAdminMix", [
            { label: "Active Lifts", value: k.activeLifts || 0, color: "#102A43" },
            { label: "Service/Other Lifts", value: inactiveLifts, color: "#929DA8" },
            { label: "Pending Complaints", value: k.pendingComplaints || 0, color: "#C81E1E" },
            { label: "Pending Quotes", value: k.pendingQuotations || 0, color: "#00B8D9" }
        ]);

        const rep = state.report || {};
        const perf = rep.employeePerformance || [];
        const sum = rep.summary || {};
        const topTeam = perf.slice(0, 5).map((p, idx) => ({
            label: (p.name || p.employee_code || "Eng").split(" ")[0],
            value: (p.completedServices || 0) + (p.resolvedComplaints || 0),
            color: idx % 2 === 0 ? "#102A43" : "#B87345"
        }));
        LavishUI.drawBarChart("chartReportTeam", topTeam.length ? topTeam : [{ label: "No Team Data", value: 0, color: "#929DA8" }]);
        LavishUI.drawDonutChart("chartReportStatus", [
            { label: "Services Done", value: sum.completedServices || 0, color: "#102A43" },
            { label: "Complaints Solved", value: sum.resolvedComplaints || 0, color: "#00B8D9" },
            { label: "Verified Payments", value: sum.verifiedPaymentsCount || 0, color: "#B87345" }
        ]);
    }

    function empOptions(selectedId) {
        return `<option value="">Unassigned</option>` + state.employees.map(e => {
            const label = e.users ? `${e.users.full_name} (${e.employee_code})` : e.employee_code;
            return `<option value="${e.employee_id}" ${e.employee_id === selectedId ? "selected" : ""}>${LavishUI.escapeHtml(label)}</option>`;
        }).join("");
    }

    async function loadOverview() {
        const res = await LavishAPI.get("/api/admin/dashboard");
        const k = res.kpis || {};
        state.overviewKpis = k;
        document.getElementById("kpiCustomers").textContent = k.totalCustomers ?? 0;
        document.getElementById("kpiEmployees").textContent = k.totalEmployees ?? 0;
        document.getElementById("kpiTotalLifts").textContent = k.totalLifts ?? 0;
        document.getElementById("kpiActiveLifts").textContent = k.activeLifts ?? 0;
        document.getElementById("kpiComplaints").textContent = k.pendingComplaints ?? 0;
        document.getElementById("kpiQuotations").textContent = k.pendingQuotations ?? 0;
        document.getElementById("kpiServices").textContent = k.ongoingServices ?? 0;
        document.getElementById("kpiRevenue").textContent = LavishUI.formatCurrency(k.monthlyRevenue || 0);
        requestAnimationFrame(() => renderCharts());

        const body = document.getElementById("overviewComplaintsBody");
        const rows = res.recentComplaints || [];
        body.innerHTML = rows.length ? rows.map(c => `
            <tr>
                <td>${LavishUI.escapeHtml(c.complaint_number || c.complaint_id.slice(0, 8))}</td>
                <td>${LavishUI.escapeHtml(c.customers && c.customers.users ? c.customers.users.full_name : "—")}</td>
                <td>${LavishUI.escapeHtml(c.complaint_title)}</td>
                <td><span class="status-pill ${c.priority}">${LavishUI.escapeHtml(c.priority)}</span></td>
                <td><span class="status-pill ${c.complaint_status}">${LavishUI.escapeHtml(c.complaint_status)}</span></td>
            </tr>
        `).join("") : `<tr><td colspan="5" class="empty-state">No complaints recorded yet.</td></tr>`;
    }

    async function loadCustomers() {
        const res = await LavishAPI.get("/api/admin/customers");
        state.customers = res.customers || [];
        const selOpts = `<option value="">Select Customer</option>` + state.customers.map(c =>
            `<option value="${c.customer_id}">${LavishUI.escapeHtml(c.users ? c.users.full_name : c.customer_code)} (${LavishUI.escapeHtml(c.building_name || c.customer_code || "")})</option>`
        ).join("");
        ["liftCustomerSelect", "srvCustSelect", "invCustomerSelect"].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.innerHTML = selOpts;
        });

        const tbody = document.getElementById("customersTableBody");
        tbody.innerHTML = state.customers.length ? state.customers.map(c => `
            <tr>
                <td>${LavishUI.escapeHtml(c.customer_code || "—")}</td>
                <td>${LavishUI.escapeHtml(c.users ? c.users.full_name : "—")}</td>
                <td>${LavishUI.escapeHtml(c.building_name || c.company_name || "—")}</td>
                <td>${LavishUI.escapeHtml(c.users ? c.users.email : "")}<br><small>${LavishUI.escapeHtml(c.users ? c.users.phone : "")}</small></td>
                <td><span class="status-pill ${c.amc_status}">${LavishUI.escapeHtml(c.amc_plan)} (${LavishUI.escapeHtml(c.amc_status)})</span></td>
                <td>
                    <button class="btn-lavish btn-outline btn-sm" onclick="AdminApp.activateAmc('${c.customer_id}')">Activate AMC</button>
                    <button class="btn-lavish btn-silver btn-sm" onclick="AdminApp.deleteCustomer('${c.customer_id}')">Delete</button>
                </td>
            </tr>
        `).join("") : `<tr><td colspan="6" class="empty-state">No customers found.</td></tr>`;
        LavishUI.enhanceTable({ tableId: "customersTable", searchInputId: "custSearch", filterSelectId: "custAmcFilter", filterColIndex: 4, paginationId: "custPager" });
    }

    async function loadEmployees() {
        const res = await LavishAPI.get("/api/admin/employees");
        state.employees = res.employees || [];
        const empSel = `<option value="">Assign Technician</option>` + state.employees.map(e =>
            `<option value="${e.employee_id}">${LavishUI.escapeHtml(e.users ? e.users.full_name : e.employee_code)}</option>`
        ).join("");
        ["liftEmpSelect", "srvEmpSelect"].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.innerHTML = empSel;
        });

        const tbody = document.getElementById("employeesTableBody");
        tbody.innerHTML = state.employees.length ? state.employees.map(e => `
            <tr>
                <td>${LavishUI.escapeHtml(e.employee_code)}</td>
                <td>${LavishUI.escapeHtml(e.users ? e.users.full_name : "—")}<br><small>${LavishUI.escapeHtml(e.users ? e.users.email : "")}</small></td>
                <td>${LavishUI.escapeHtml(e.department)}</td>
                <td>${LavishUI.escapeHtml(e.designation)}</td>
                <td><span class="status-pill ${e.employee_status}">${LavishUI.escapeHtml(e.employee_status)}</span></td>
                <td>
                    <button class="btn-lavish btn-outline btn-sm" onclick="AdminApp.toggleEmpStatus('${e.employee_id}', '${e.employee_status}')">Toggle Status</button>
                </td>
            </tr>
        `).join("") : `<tr><td colspan="6" class="empty-state">No employees found.</td></tr>`;
        LavishUI.enhanceTable({ tableId: "employeesTable", searchInputId: "empSearch", filterSelectId: "empStatusFilter", filterColIndex: 4, paginationId: "empPager" });
    }

    async function loadModels() {
        const res = await LavishAPI.get("/api/admin/models");
        state.models = res.models || [];
        const mSel = document.getElementById("liftModelSelect");
        if (mSel) {
            mSel.innerHTML = `<option value="">Select Model</option>` + state.models.map(m =>
                `<option value="${m.model_id}">${LavishUI.escapeHtml(m.model_name)}</option>`
            ).join("");
        }

        const tbody = document.getElementById("modelsTableBody");
        tbody.innerHTML = state.models.map(m => `
            <tr>
                <td><strong>${LavishUI.escapeHtml(m.model_name)}</strong></td>
                <td>${LavishUI.escapeHtml(m.category)}</td>
                <td>${LavishUI.escapeHtml(m.capacity)}</td>
                <td>${LavishUI.escapeHtml(m.speed)}</td>
                <td><input type="number" class="form-control" id="price-${m.model_id}" value="${m.base_price ?? ""}" placeholder="Unset" style="width:140px;"></td>
                <td>
                    <select class="form-control" id="avail-${m.model_id}" style="width:140px;">
                        ${["Available", "Custom Order", "Discontinued"].map(s => `<option value="${s}" ${m.availability_status === s ? "selected" : ""}>${s}</option>`).join("")}
                    </select>
                </td>
                <td><button class="btn-lavish btn-lime btn-sm" onclick="AdminApp.saveModel('${m.model_id}')">Save</button></td>
            </tr>
        `).join("");
        LavishUI.enhanceTable({ tableId: "modelsTable" });
    }

    async function loadLifts() {
        const res = await LavishAPI.get("/api/admin/lifts");
        state.lifts = res.lifts || [];
        const tbody = document.getElementById("liftsTableBody");
        tbody.innerHTML = state.lifts.length ? state.lifts.map(l => `
            <tr>
                <td>${LavishUI.escapeHtml(l.lift_name)}</td>
                <td>${LavishUI.escapeHtml(l.lift_model)}</td>
                <td>${LavishUI.escapeHtml(l.customers && l.customers.users ? l.customers.users.full_name : "—")}</td>
                <td>${l.floors}</td>
                <td>${LavishUI.escapeHtml(l.employees && l.employees.users ? l.employees.users.full_name : "Unassigned")}</td>
                <td><span class="status-pill ${l.lift_status}">${LavishUI.escapeHtml(l.lift_status)}</span></td>
                <td><button class="btn-lavish btn-silver btn-sm" onclick="AdminApp.deleteLift('${l.lift_id}')">Delete</button></td>
            </tr>
        `).join("") : `<tr><td colspan="7" class="empty-state">No lifts installed yet.</td></tr>`;
        LavishUI.enhanceTable({ tableId: "liftsTable", searchInputId: "liftSearch", filterSelectId: "liftStatusFilter", filterColIndex: 5, paginationId: "liftPager" });
    }

    async function loadQuotations() {
        const res = await LavishAPI.get("/api/admin/quotations");
        state.quotations = res.quotations || [];
        const tbody = document.getElementById("quotationsTableBody");
        tbody.innerHTML = state.quotations.length ? state.quotations.map(q => `
            <tr>
                <td>${LavishUI.escapeHtml(q.quotation_number || "—")}</td>
                <td>${LavishUI.escapeHtml(q.requester_name || "—")}<br><small>${LavishUI.escapeHtml(q.requester_email || "")}</small></td>
                <td>${LavishUI.escapeHtml(q.lift_models ? q.lift_models.model_name : (q.requirements && q.requirements.configuration ? q.requirements.configuration.model_name : "Custom"))}</td>
                <td style="max-width:220px;white-space:normal;font-size:0.78rem;">${LavishUI.escapeHtml(JSON.stringify(q.requirements || {}))}</td>
                <td><input type="number" class="form-control" id="qamt-${q.quotation_id}" value="${q.quoted_amount ?? ""}" style="width:120px;"></td>
                <td>
                    <select class="form-control" id="qst-${q.quotation_id}" style="width:140px;">
                        ${["Pending", "Under Review", "Quoted", "Approved", "Rejected", "Converted"].map(s => `<option value="${s}" ${q.quotation_status === s ? "selected" : ""}>${s}</option>`).join("")}
                    </select>
                </td>
                <td><button class="btn-lavish btn-lime btn-sm" onclick="AdminApp.saveQuotation('${q.quotation_id}')">Update</button></td>
            </tr>
        `).join("") : `<tr><td colspan="7" class="empty-state">No quotation requests yet.</td></tr>`;
        LavishUI.enhanceTable({ tableId: "quotationsTable", searchInputId: "quoteSearch", filterSelectId: "quoteStatusFilter", filterColIndex: 5, paginationId: "quotePager" });
    }

    async function loadComplaints() {
        const res = await LavishAPI.get("/api/admin/complaints");
        state.complaints = res.complaints || [];
        const tbody = document.getElementById("complaintsTableBody");
        tbody.innerHTML = state.complaints.length ? state.complaints.map(c => `
            <tr>
                <td>${LavishUI.escapeHtml(c.complaint_number || "—")}</td>
                <td>${LavishUI.escapeHtml(c.customers && c.customers.users ? c.customers.users.full_name : "—")}</td>
                <td>${LavishUI.escapeHtml(c.complaint_title)}</td>
                <td><span class="status-pill ${c.priority}">${LavishUI.escapeHtml(c.priority)}</span></td>
                <td><select class="form-control" id="cemp-${c.complaint_id}" style="width:170px;">${empOptions(c.assigned_employee)}</select></td>
                <td>
                    <select class="form-control" id="cst-${c.complaint_id}" style="width:140px;">
                        ${["Pending", "Assigned", "In Progress", "Resolved", "Closed"].map(s => `<option value="${s}" ${c.complaint_status === s ? "selected" : ""}>${s}</option>`).join("")}
                    </select>
                </td>
                <td><button class="btn-lavish btn-lime btn-sm" onclick="AdminApp.saveComplaint('${c.complaint_id}')">Save</button></td>
            </tr>
        `).join("") : `<tr><td colspan="7" class="empty-state">No complaints found.</td></tr>`;
        LavishUI.enhanceTable({ tableId: "complaintsTable", searchInputId: "cmpSearch", filterSelectId: "cmpStatusFilter", filterColIndex: 5, paginationId: "cmpPager" });
    }

    async function loadServices() {
        const res = await LavishAPI.get("/api/admin/services");
        state.services = res.services || [];
        const tbody = document.getElementById("servicesTableBody");
        tbody.innerHTML = state.services.length ? state.services.map(s => `
            <tr>
                <td>${LavishUI.escapeHtml(s.service_number || "—")}</td>
                <td>${LavishUI.escapeHtml(s.service_type)}</td>
                <td>${LavishUI.escapeHtml((s.customers && s.customers.users && s.customers.users.full_name) || s.requester_name || "—")}</td>
                <td><select class="form-control" id="semp-${s.service_id}" style="width:170px;">${empOptions(s.employee_id)}</select></td>
                <td>${LavishUI.formatDate(s.scheduled_date)}</td>
                <td>
                    <select class="form-control" id="sst-${s.service_id}" style="width:140px;">
                        ${["Requested", "Scheduled", "In Progress", "Completed", "Cancelled"].map(st => `<option value="${st}" ${s.service_status === st ? "selected" : ""}>${st}</option>`).join("")}
                    </select>
                </td>
                <td><button class="btn-lavish btn-lime btn-sm" onclick="AdminApp.saveService('${s.service_id}')">Save</button></td>
            </tr>
        `).join("") : `<tr><td colspan="7" class="empty-state">No service requests yet.</td></tr>`;
        LavishUI.enhanceTable({ tableId: "servicesTable", searchInputId: "srvSearch", filterSelectId: "srvStatusFilter", filterColIndex: 5, paginationId: "srvPager" });
    }

    async function loadAttendance() {
        const res = await LavishAPI.get("/api/admin/attendance");
        state.attendance = res.attendance || [];
        const tbody = document.getElementById("attendanceTableBody");
        tbody.innerHTML = state.attendance.length ? state.attendance.map(a => `
            <tr>
                <td>${LavishUI.formatDate(a.attendance_date)}</td>
                <td>${LavishUI.escapeHtml(a.employees && a.employees.users ? a.employees.users.full_name : "—")}</td>
                <td>${a.check_in ? new Date(a.check_in).toLocaleTimeString() : "—"}</td>
                <td>${a.check_out ? new Date(a.check_out).toLocaleTimeString() : "—"}</td>
                <td>${a.working_hours ?? "—"}</td>
                <td><span class="status-pill ${a.attendance_status}">${LavishUI.escapeHtml(a.attendance_status)}</span></td>
            </tr>
        `).join("") : `<tr><td colspan="6" class="empty-state">No attendance records yet.</td></tr>`;
    }

    async function loadInvoicesAndPayments() {
        const [invRes, payRes] = await Promise.all([
            LavishAPI.get("/api/admin/invoices"),
            LavishAPI.get("/api/payments")
        ]);
        state.invoices = invRes.invoices || [];
        state.payments = payRes.payments || [];

        document.getElementById("invoicesTableBody").innerHTML = state.invoices.length ? state.invoices.map(i => `
            <tr>
                <td>${LavishUI.escapeHtml(i.invoice_number)}</td>
                <td>${LavishUI.escapeHtml(i.customers && i.customers.users ? i.customers.users.full_name : "—")}</td>
                <td>${LavishUI.escapeHtml(i.invoice_type)}</td>
                <td>${LavishUI.formatCurrency(i.total_amount)}</td>
                <td>${LavishUI.formatDate(i.due_date)}</td>
                <td><span class="status-pill ${i.payment_status}">${LavishUI.escapeHtml(i.payment_status)}</span></td>
            </tr>
        `).join("") : `<tr><td colspan="6" class="empty-state">No invoices generated yet.</td></tr>`;
        LavishUI.enhanceTable({ tableId: "invoicesTable", searchInputId: "invSearch", filterSelectId: "invStatusFilter", filterColIndex: 5, paginationId: "invPager" });

        document.getElementById("paymentsTableBody").innerHTML = state.payments.length ? state.payments.map(p => `
            <tr>
                <td>${LavishUI.escapeHtml(p.transaction_reference || p.payment_id.slice(0, 8))}</td>
                <td>${LavishUI.escapeHtml(p.invoices ? p.invoices.invoice_number : "—")}</td>
                <td>${LavishUI.formatCurrency(p.amount)}</td>
                <td>${LavishUI.escapeHtml(p.payment_method)}</td>
                <td><span class="status-pill ${p.payment_status}">${LavishUI.escapeHtml(p.payment_status)}</span></td>
                <td>${LavishUI.formatDate(p.verified_at || p.created_at)}</td>
            </tr>
        `).join("") : `<tr><td colspan="6" class="empty-state">No payments recorded yet.</td></tr>`;
        LavishUI.enhanceTable({ tableId: "paymentsTable", searchInputId: "paySearch", filterSelectId: "payStatusFilter", filterColIndex: 4, paginationId: "payPager" });
    }

    async function loadReports() {
        const s = document.getElementById("repStart").value;
        const e = document.getElementById("repEnd").value;
        const qs = new URLSearchParams();
        if (s) qs.set("startDate", s);
        if (e) qs.set("endDate", e);
        const res = await LavishAPI.get(`/api/admin/reports?${qs.toString()}`);
        state.report = res;
        const sum = res.summary || {};

        document.getElementById("reportMetricsGrid").innerHTML = `
            <div class="kpi-card"><span>Customer Growth</span><strong>${sum.customerGrowthCount ?? 0}</strong></div>
            <div class="kpi-card"><span>Lift Installations</span><strong>${sum.liftInstallationsCount ?? 0}</strong></div>
            <div class="kpi-card"><span>Completed Services</span><strong>${sum.completedServices ?? 0} / ${sum.totalServices ?? 0}</strong></div>
            <div class="kpi-card"><span>Complaints Resolved</span><strong>${sum.resolvedComplaints ?? 0} / ${sum.totalComplaints ?? 0}</strong></div>
            <div class="kpi-card"><span>Verified Revenue</span><strong>${LavishUI.formatCurrency(sum.revenueTotal || 0)}</strong></div>
            <div class="kpi-card"><span>Outstanding Invoices</span><strong>${LavishUI.formatCurrency(sum.outstandingAmount || 0)}</strong></div>
            <div class="kpi-card"><span>Verified Payments</span><strong>${sum.verifiedPaymentsCount ?? 0}</strong></div>
            <div class="kpi-card"><span>Quotation Conversion</span><strong>${sum.quotationConversionRate ?? 0}%</strong></div>
        `;

        const perf = res.employeePerformance || [];
        document.getElementById("reportPerfBody").innerHTML = perf.length ? perf.map(p => `
            <tr>
                <td>${LavishUI.escapeHtml(p.employee_code)}</td>
                <td>${LavishUI.escapeHtml(p.name)}</td>
                <td>${LavishUI.escapeHtml(p.department)}</td>
                <td>${p.completedServices} / ${p.totalServices}</td>
                <td>${p.resolvedComplaints} / ${p.totalComplaints}</td>
                <td>${p.rating ?? "—"}</td>
            </tr>
        `).join("") : `<tr><td colspan="6" class="empty-state">No employee report data.</td></tr>`;
        requestAnimationFrame(() => renderCharts());
    }

    async function loadSettingsAndLogs() {
        const [setRes, msgRes, logRes] = await Promise.all([
            LavishAPI.get("/api/admin/settings"),
            LavishAPI.get("/api/admin/contact-messages"),
            LavishAPI.get("/api/admin/activity-logs")
        ]);
        const s = setRes.settings || {};
        document.getElementById("setCompanyName").value = s.company_name || "";
        document.getElementById("setSupportEmail").value = s.support_email || "";
        document.getElementById("setSupportPhone").value = s.support_phone || "";
        document.getElementById("setGst").value = s.gst_number || "";
        document.getElementById("setAddress").value = s.office_address || "";

        const msgs = msgRes.messages || [];
        document.getElementById("contactMsgBody").innerHTML = msgs.length ? msgs.map(m => `
            <tr>
                <td>${LavishUI.escapeHtml(m.name)}</td>
                <td>${LavishUI.escapeHtml(m.email)}</td>
                <td>${LavishUI.escapeHtml(m.subject)}</td>
                <td style="max-width:240px;white-space:normal;">${LavishUI.escapeHtml(m.message)}</td>
                <td><span class="status-pill ${m.status}">${LavishUI.escapeHtml(m.status)}</span></td>
                <td><button class="btn-lavish btn-outline btn-sm" onclick="AdminApp.markMsgReplied('${m.message_id}')">Mark Replied</button></td>
            </tr>
        `).join("") : `<tr><td colspan="6" class="empty-state">No contact messages yet.</td></tr>`;

        const logs = logRes.logs || [];
        document.getElementById("activityLogBody").innerHTML = logs.length ? logs.map(l => `
            <tr>
                <td>${new Date(l.created_at).toLocaleString()}</td>
                <td>${LavishUI.escapeHtml(l.users ? l.users.full_name : "System")}</td>
                <td>${LavishUI.escapeHtml(l.action)}</td>
                <td>${LavishUI.escapeHtml(l.entity_type)}</td>
            </tr>
        `).join("") : `<tr><td colspan="4" class="empty-state">No activity logs yet.</td></tr>`;
    }

    async function loadAll() {
        await Promise.all([
            loadOverview(),
            loadEmployees(),
            loadCustomers(),
            loadModels(),
            loadLifts(),
            loadQuotations(),
            loadComplaints(),
            loadServices(),
            loadAttendance(),
            loadInvoicesAndPayments(),
            loadReports(),
            loadSettingsAndLogs()
        ]);
    }

    // ================= BINDINGS & ACTIONS =================
    document.querySelectorAll("#adminMenu button[data-section]").forEach(btn => {
        btn.addEventListener("click", () => switchSection(btn.getAttribute("data-section")));
    });

    document.getElementById("adminLogoutBtn").addEventListener("click", () => LavishAuth.logout());
    document.getElementById("notifBellBtn").addEventListener("click", () => switchSection("notifications"));

    document.getElementById("createCustomerForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            await LavishAPI.post("/api/admin/customers", {
                full_name: document.getElementById("custName").value.trim(),
                email: document.getElementById("custEmail").value.trim(),
                phone: document.getElementById("custPhone").value.trim(),
                password: document.getElementById("custPass").value,
                building_name: document.getElementById("custBuilding").value.trim(),
                amc_plan: document.getElementById("custAmcPlan").value,
                amc_status: document.getElementById("custAmcPlan").value === "None" ? "None" : "Active"
            });
            e.target.reset();
            LavishUI.toast("Customer created.", "success");
            await Promise.all([loadCustomers(), loadOverview()]);
        } catch (err) { LavishUI.toast(err.message, "error"); }
    });

    document.getElementById("createEmployeeForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            await LavishAPI.post("/api/admin/employees", {
                full_name: document.getElementById("empName").value.trim(),
                email: document.getElementById("empEmail").value.trim(),
                phone: document.getElementById("empPhone").value.trim(),
                password: document.getElementById("empPass").value,
                department: document.getElementById("empDept").value.trim(),
                designation: document.getElementById("empDesig").value.trim(),
                role: document.getElementById("empRole").value,
                salary: document.getElementById("empSalary").value
            });
            e.target.reset();
            LavishUI.toast("Staff account provisioned.", "success");
            await Promise.all([loadEmployees(), loadOverview()]);
        } catch (err) { LavishUI.toast(err.message, "error"); }
    });

    document.getElementById("createLiftForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const modelId = document.getElementById("liftModelSelect").value;
        const model = state.models.find(m => m.model_id === modelId);
        try {
            await LavishAPI.post("/api/admin/lifts", {
                customer_id: document.getElementById("liftCustomerSelect").value,
                model_id: modelId || null,
                assigned_employee: document.getElementById("liftEmpSelect").value || null,
                lift_name: document.getElementById("liftName").value.trim(),
                lift_model: model ? model.model_name : "Custom Elevator",
                lift_type: model ? model.category : "Passenger",
                capacity: model ? model.capacity : "6 Passengers",
                speed: model ? model.speed : "1.0 m/s",
                floors: Number(document.getElementById("liftFloors").value) || 4,
                location: document.getElementById("liftLocation").value.trim(),
                installation_date: document.getElementById("liftInstallDate").value || null,
                warranty_expiry: document.getElementById("liftWarrantyDate").value || null
            });
            e.target.reset();
            LavishUI.toast("Lift registered.", "success");
            await Promise.all([loadLifts(), loadOverview()]);
        } catch (err) { LavishUI.toast(err.message, "error"); }
    });

    document.getElementById("createServiceForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            await LavishAPI.post("/api/admin/services", {
                customer_id: document.getElementById("srvCustSelect").value || null,
                employee_id: document.getElementById("srvEmpSelect").value || null,
                service_type: document.getElementById("srvTypeSelect").value,
                scheduled_date: document.getElementById("srvScheduleDate").value || null,
                service_notes: document.getElementById("srvNotesInput").value.trim(),
                service_status: "Scheduled"
            });
            e.target.reset();
            LavishUI.toast("Service scheduled.", "success");
            await Promise.all([loadServices(), loadOverview()]);
        } catch (err) { LavishUI.toast(err.message, "error"); }
    });

    document.getElementById("createInvoiceForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            await LavishAPI.post("/api/admin/invoices", {
                customer_id: document.getElementById("invCustomerSelect").value,
                invoice_type: document.getElementById("invTypeSelect").value,
                amount: Number(document.getElementById("invAmount").value),
                tax_amount: Number(document.getElementById("invTax").value || 0),
                due_date: document.getElementById("invDueDate").value,
                description: document.getElementById("invDesc").value.trim()
            });
            e.target.reset();
            LavishUI.toast("Invoice generated & customer notified.", "success");
            await loadInvoicesAndPayments();
        } catch (err) { LavishUI.toast(err.message, "error"); }
    });

    document.getElementById("companySettingsForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            await LavishAPI.put("/api/admin/settings", {
                company_name: document.getElementById("setCompanyName").value.trim(),
                support_email: document.getElementById("setSupportEmail").value.trim(),
                support_phone: document.getElementById("setSupportPhone").value.trim(),
                gst_number: document.getElementById("setGst").value.trim(),
                office_address: document.getElementById("setAddress").value.trim()
            });
            LavishUI.toast("Company settings saved.", "success");
        } catch (err) { LavishUI.toast(err.message, "error"); }
    });

    document.getElementById("btnRunReport").addEventListener("click", loadReports);
    document.getElementById("btnExportCSV").addEventListener("click", () => {
        const perf = (state.report && state.report.employeePerformance) || [];
        LavishUI.exportCSV(
            "lavish-performance-report.csv",
            ["Code", "Employee", "Department", "Services Completed", "Complaints Resolved", "Rating"],
            perf.map(p => [p.employee_code, p.name, p.department, `${p.completedServices}/${p.totalServices}`, `${p.resolvedComplaints}/${p.totalComplaints}`, p.rating])
        );
    });
    document.getElementById("btnExportPDF").addEventListener("click", () => {
        LavishUI.printSectionPDF("Enterprise Analytics Report", document.getElementById("reportTableWrap").innerHTML);
    });

    document.getElementById("btnMarkAllRead").addEventListener("click", async () => {
        await LavishNotifications.markAllRead();
        LavishUI.toast("Notifications marked read.", "success");
    });

    global.AdminApp = {
        switchSection,
        activateAmc: async (id) => {
            await LavishAPI.patch(`/api/admin/customers/${id}`, { amc_status: "Active", amc_plan: "Comprehensive" });
            LavishUI.toast("Customer AMC activated.", "success");
            loadCustomers();
        },
        deleteCustomer: async (id) => {
            if (!LavishUI.confirmAction("Delete customer record? This removes their profile access.")) return;
            await LavishAPI.del(`/api/admin/customers/${id}`);
            loadCustomers();
        },
        toggleEmpStatus: async (id, cur) => {
            const next = cur === "Active" ? "On Leave" : "Active";
            await LavishAPI.patch(`/api/admin/employees/${id}`, { employee_status: next });
            loadEmployees();
        },
        deleteLift: async (id) => {
            if (!LavishUI.confirmAction("Remove this lift record?")) return;
            await LavishAPI.del(`/api/admin/lifts/${id}`);
            loadLifts();
        },
        saveModel: async (id) => {
            const price = document.getElementById(`price-${id}`).value;
            const avail = document.getElementById(`avail-${id}`).value;
            await LavishAPI.patch(`/api/admin/models/${id}`, { base_price: price === "" ? null : Number(price), availability_status: avail });
            LavishUI.toast("Elevator model updated.", "success");
        },
        saveQuotation: async (id) => {
            const amt = document.getElementById(`qamt-${id}`).value;
            const st = document.getElementById(`qst-${id}`).value;
            await LavishAPI.patch(`/api/admin/quotations/${id}`, { quoted_amount: amt, quotation_status: st });
            LavishUI.toast("Quotation updated.", "success");
            loadOverview();
        },
        saveComplaint: async (id) => {
            const emp = document.getElementById(`cemp-${id}`).value;
            const st = document.getElementById(`cst-${id}`).value;
            await LavishAPI.patch(`/api/admin/complaints/${id}`, { assigned_employee: emp || null, complaint_status: st });
            LavishUI.toast("Complaint updated.", "success");
            loadOverview();
        },
        saveService: async (id) => {
            const emp = document.getElementById(`semp-${id}`).value;
            const st = document.getElementById(`sst-${id}`).value;
            await LavishAPI.patch(`/api/admin/services/${id}`, { employee_id: emp || null, service_status: st });
            LavishUI.toast("Service updated.", "success");
            loadOverview();
        },
        markMsgReplied: async (id) => {
            await LavishAPI.patch(`/api/admin/contact-messages/${id}`, { status: "Replied" });
            loadSettingsAndLogs();
        }
    };

    document.addEventListener("DOMContentLoaded", async () => {
        const session = await LavishAuth.requireAuth(["Administrator"]);
        if (!session) return;

        document.getElementById("adminName").textContent = session.user.full_name;
        document.getElementById("adminEmail").textContent = session.user.email;
        document.getElementById("adminAvatar").textContent = (session.user.full_name || "A")[0].toUpperCase();

        await LavishNotifications.init(session.user, (list) => {
            const unread = list.filter(n => !n.is_read).length;
            document.getElementById("notifBadge").textContent = unread;
            document.getElementById("adminNotifList").innerHTML = list.length ? list.map(n => `
                <div style="padding:12px;border-bottom:1px solid var(--glass-border);display:flex;justify-content:space-between;">
                    <div><strong>${LavishUI.escapeHtml(n.title)}</strong><p style="font-size:0.86rem;color:var(--text-secondary);">${LavishUI.escapeHtml(n.message)}</p></div>
                    <small style="color:var(--text-secondary);">${LavishUI.formatDate(n.created_at)}</small>
                </div>
            `).join("") : '<div class="empty-state">No notifications.</div>';
        });

        let chartResizeRaf = null;
        window.addEventListener("resize", () => {
            if (chartResizeRaf) cancelAnimationFrame(chartResizeRaf);
            chartResizeRaf = requestAnimationFrame(() => renderCharts());
        });

        await loadAll().catch(err => LavishUI.toast(err.message, "error"));
        if (window.LavishRealtime) {
            window.LavishRealtime.subscribeTables(
                "lavish-admin-live-ops",
                [
                    { table: "complaints" },
                    { table: "services" },
                    { table: "quotation_requests" },
                    { table: "contact_messages" },
                    { table: "payments" }
                ],
                () => {
                    loadOverview();
                }
            );
        }
        if (window.location.hash) {
            const target = window.location.hash.replace("#", "");
            if (document.getElementById(`sec-${target}`)) switchSection(target);
        }
    });
})(window);
