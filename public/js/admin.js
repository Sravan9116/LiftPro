/**
 * LAVISH Administrator & Super Administrator ERP Dashboard Controller (admin.js)
 */
(function (global) {
    const state = {
        user: null,
        overview: null,
        customers: [],
        employees: [],
        lifts: [],
        models: [],
        quotations: [],
        complaints: [],
        services: [],
        attendanceLive: null,
        invoices: [],
        payments: [],
        report: null,
        contactMessages: [],
        logs: []
    };
    global._adminState = state;

    const SECTION_TITLES = {
        overview: "Enterprise Control Center",
        employees: "Employees Management",
        departments: "Departments & Structure",
        designations: "Designations & Ranks",
        attendance: "Real-Time Attendance Monitoring",
        "live-staff": "Live Field Staff Monitoring",
        shifts: "Shift & Geofence Locations",
        leave: "Leave Management & Approvals",
        holidays: "Company Holidays",
        payroll: "Payroll & Salary Processing",
        performance: "Employee Performance",
        "emp-docs": "Private Employee Documents",
        customers: "Customer Management",
        enquiries: "Customer Enquiries",
        quotations: "Quotations Management",
        "cust-docs": "Customer Documents",
        feedback: "Customer Feedback",
        models: "Elevator Models Catalogue",
        lifts: "Registered Elevators",
        "custom-configs": "3D Custom Configurations",
        installations: "Elevator Installations",
        "install-progress": "14-Stage Installation Progress",
        warranty: "Elevator Warranty & Certification",
        "lift-docs": "Elevator & Inspection Documents",
        complaints: "Complaint Management (10-Stage)",
        emergency: "Emergency Requests",
        services: "Service Assignments",
        "maint-calendar": "Preventive Maintenance Calendar",
        "service-history": "Completed Service History",
        amc: "AMC Contracts & Renewals",
        "tech-reports": "Technician Reports",
        inventory: "Spare Parts Inventory",
        stock: "Stock Inward / Outward Ledger",
        suppliers: "Suppliers Directory",
        "purchase-orders": "Purchase Orders",
        "material-requests": "Technician Material Requests",
        invoices: "Tax Invoices & Itemized Billing",
        payments: "Payments Ledger",
        outstanding: "Outstanding Balances",
        expenses: "Expenses & Reimbursements",
        "payroll-reports": "Payroll Reports",
        "financial-reports": "Financial Reports",
        notifications: "Notifications & Inbox",
        announcements: "Company Announcements",
        "support-chat": "Customer Support Chat Desk",
        "email-mgmt": "Email Templates & SMTP Status",
        permissions: "RBAC User Permissions Matrix",
        "activity-logs": "Audit & Activity Logs",
        reports: "Enterprise Reports & Exports (18 Modules)",
        settings: "Company & Policy Settings",
        security: "Security Settings",
        profile: "My Profile"
    };

    function switchSection(name) {
        if (!document.getElementById(`sec-${name}`)) name = "overview";
        document.querySelectorAll("#adminMenu button[data-section]").forEach((b) => {
            b.classList.toggle("active", b.getAttribute("data-section") === name);
        });
        document.querySelectorAll(".dash-section").forEach((sec) => {
            sec.classList.toggle("active", sec.id === `sec-${name}`);
        });
        const label = SECTION_TITLES[name] || "Administrator";
        const pt = document.getElementById("pageTitle");
        if (pt) pt.textContent = label;
        if (global.LavishERP) global.LavishERP.setBreadcrumb(label);
        const sidebar = document.getElementById("adminSidebar");
        if (sidebar) sidebar.classList.remove("open");

        if (name === "overview" || name === "reports") {
            requestAnimationFrame(() => renderCharts());
        }
        if (global.AdminERP && typeof global.AdminERP.onSectionActivated === "function") {
            global.AdminERP.onSectionActivated(name);
        }
    }

    function renderCharts() {
        const ov = state.overview || {};
        const k = ov.kpis || {};
        const charts = ov.charts || {};
        const series = charts.monthlySeries || [];

        if (global.LavishERP) {
            LavishERP.renderChart("chartAdminOps", "bar",
                series.length ? series.map((s) => s.label) : ["Current"],
                [{
                    label: "Monthly Verified Revenue (INR)",
                    data: series.length ? series.map((s) => s.revenue) : [k.monthlyRevenue || 0],
                    backgroundColor: "#102A43",
                    borderRadius: 6
                }]
            );

            const cmp = charts.complaintStats || {};
            const srv = charts.serviceStats || {};
            const amc = charts.amcMix || {};
            LavishERP.renderChart("chartAdminMix", "doughnut",
                ["Resolved Complaints", "Open Complaints", "Done Services", "Active AMCs", "Expiring AMCs"],
                [{
                    data: [cmp.resolved || 0, cmp.open || 0, srv.completed || 0, amc.active || 0, amc.pendingRenewal || 0],
                    backgroundColor: ["#16A34A", "#DC2626", "#2563EB", "#B87345", "#D97706"]
                }]
            );

            LavishERP.renderChart("chartAdminGrowth", "line",
                series.map((s) => s.label),
                [
                    { label: "New Customers", data: series.map((s) => s.customers), borderColor: "#2563EB", backgroundColor: "rgba(37,99,235,0.12)", tension: 0.35, fill: true },
                    { label: "Installations", data: series.map((s) => s.installations), borderColor: "#B87345", backgroundColor: "rgba(184,115,69,0.12)", tension: 0.35, fill: true }
                ]
            );

            const depts = charts.departments || [];
            LavishERP.renderChart("chartAdminDepts", "bar",
                depts.length ? depts.map((d) => d.name) : ["Workforce"],
                [{
                    label: "Active Headcount",
                    data: depts.length ? depts.map((d) => d.employees) : [0],
                    backgroundColor: "#B87345",
                    borderRadius: 6
                }]
            );

            const rep = state.report || {};
            const perf = rep.employeePerformance || [];
            const sum = rep.summary || {};
            LavishERP.renderChart("chartReportTeam", "bar",
                perf.length ? perf.slice(0, 6).map((p) => (p.name || p.employee_code).split(" ")[0]) : ["Team"],
                [{ label: "Tasks Completed", data: perf.length ? perf.slice(0, 6).map((p) => p.completedServices + p.resolvedComplaints) : [0], backgroundColor: "#102A43", borderRadius: 6 }]
            );
            LavishERP.renderChart("chartReportStatus", "doughnut",
                ["Services Done", "Complaints Resolved", "Verified Payments"],
                [{ data: [sum.completedServices || 0, sum.resolvedComplaints || 0, sum.verifiedPaymentsCount || 0], backgroundColor: ["#16A34A", "#2563EB", "#B87345"] }]
            );
        }
    }

    function empOptions(selectedId) {
        return `<option value="">Unassigned</option>` + state.employees.map((e) => {
            const label = e.users ? `${e.users.full_name} (${e.employee_code})` : e.employee_code;
            return `<option value="${e.employee_id}" ${e.employee_id === selectedId ? "selected" : ""}>${LavishUI.escapeHtml(label)}</option>`;
        }).join("");
    }
    global._adminEmpOptions = empOptions;

    async function loadOverview() {
        const preset = document.getElementById("dashDatePreset")?.value || "month";
        const qs = new URLSearchParams({ preset });
        if (preset === "custom") {
            const cs = document.getElementById("dashCustomStart").value;
            const ce = document.getElementById("dashCustomEnd").value;
            if (cs) qs.set("startDate", cs);
            if (ce) qs.set("endDate", ce);
        }
        const res = await LavishAPI.get(`/api/admin/dashboard?${qs.toString()}`);
        state.overview = res;
        const k = res.kpis || {};
        const fmt = (n) => (global.LavishERP ? LavishERP.formatInr(n) : LavishUI.formatCurrency(n));

        const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
        setTxt("kpiAdmins", k.totalAdmins ?? 0);
        setTxt("kpiEmployees", k.totalEmployees ?? 0);
        setTxt("kpiActiveEmp", k.activeEmployees ?? 0);
        setTxt("kpiPresent", k.presentToday ?? 0);
        setTxt("kpiAbsent", k.absentToday ?? 0);
        setTxt("kpiOnLeave", k.onLeave ?? 0);
        setTxt("kpiCheckedIn", k.checkedIn ?? 0);
        setTxt("kpiCheckedOut", k.checkedOut ?? 0);
        setTxt("kpiPendingLeaves", k.pendingLeaveApprovals ?? 0);
        setTxt("kpiCustomers", k.totalCustomers ?? 0);
        setTxt("kpiActiveCust", k.activeCustomers ?? 0);
        setTxt("kpiTotalLifts", k.totalLifts ?? 0);
        setTxt("kpiOngoingInst", k.ongoingInstallations ?? 0);
        setTxt("kpiPendingInst", k.pendingInstallations ?? 0);
        setTxt("kpiActiveAmc", k.activeAmc ?? 0);
        setTxt("kpiExpiringAmc", k.expiringAmc ?? 0);
        setTxt("kpiComplaints", k.pendingComplaints ?? 0);
        setTxt("kpiEmergency", k.emergencyComplaints ?? 0);
        setTxt("kpiCompletedSrv", k.completedServices ?? 0);
        setTxt("kpiTotalRevenue", fmt(k.totalRevenue || 0));
        setTxt("kpiOutstanding", fmt(k.outstandingPayments || 0));
        setTxt("kpiMonthlyExp", fmt(k.monthlyExpenses || 0));
        setTxt("kpiPayrollExp", fmt(k.payrollExpenses || 0));
        setTxt("kpiNetSummary", fmt(k.netFinancialSummary || 0));

        if (res.dateRange) {
            setTxt("dashFilterMeta", `Range: ${res.dateRange.startDate} to ${res.dateRange.endDate} · Asia/Kolkata`);
        }

        requestAnimationFrame(() => renderCharts());

        const body = document.getElementById("overviewComplaintsBody");
        const rows = res.recentComplaints || [];
        if (body) {
            body.innerHTML = rows.length ? rows.map((c) => `
                <tr>
                    <td>${LavishUI.escapeHtml(c.complaint_number || c.complaint_id.slice(0, 8))}</td>
                    <td>${LavishUI.escapeHtml(c.customers && c.customers.users ? c.customers.users.full_name : "—")}</td>
                    <td>${LavishUI.escapeHtml(c.complaint_title)}</td>
                    <td><span class="status-pill ${c.priority}">${LavishUI.escapeHtml(c.priority)}</span></td>
                    <td><span class="status-pill ${c.complaint_status}">${LavishUI.escapeHtml(c.complaint_status)}</span></td>
                </tr>
            `).join("") : `<tr><td colspan="5" class="empty-state">No complaints recorded yet.</td></tr>`;
        }
    }

    async function loadCustomers() {
        const res = await LavishAPI.get("/api/admin/customers");
        state.customers = res.customers || [];
        const selOpts = `<option value="">Select Customer</option>` + state.customers.map((c) =>
            `<option value="${c.customer_id}">${LavishUI.escapeHtml(c.users ? c.users.full_name : c.customer_code)} (${LavishUI.escapeHtml(c.building_name || c.customer_code || "")})</option>`
        ).join("");
        ["liftCustomerSelect", "srvCustSelect", "invCustomerSelect", "instCustomerSelect", "amcCust", "adminChatCustSelect"].forEach((id) => {
            const el = document.getElementById(id);
            if (el) el.innerHTML = selOpts;
        });

        const tbody = document.getElementById("customersTableBody");
        if (tbody) {
            tbody.innerHTML = state.customers.length ? state.customers.map((c) => `
                <tr>
                    <td><strong>${LavishUI.escapeHtml(c.customer_code || "—")}</strong></td>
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
    }

    async function loadEmployees() {
        const res = await LavishAPI.get("/api/admin/employees");
        state.employees = res.employees || [];
        const empSel = `<option value="">Assign Engineer / Employee</option>` + state.employees.map((e) =>
            `<option value="${e.employee_id}">${LavishUI.escapeHtml(e.users ? `${e.users.full_name} (${e.employee_code})` : e.employee_code)}</option>`
        ).join("");
        ["liftEmpSelect", "srvEmpSelect", "empManagerSelect", "manAttEmp", "perfEmpSelect", "instLeadSelect", "amcTech"].forEach((id) => {
            const el = document.getElementById(id);
            if (el) el.innerHTML = empSel;
        });

        const tbody = document.getElementById("employeesTableBody");
        if (tbody) {
            tbody.innerHTML = state.employees.length ? state.employees.map((e) => `
                <tr>
                    <td><strong>${LavishUI.escapeHtml(e.employee_code)}</strong></td>
                    <td>${LavishUI.escapeHtml(e.users ? e.users.full_name : "—")}<br><small>${LavishUI.escapeHtml(e.users ? e.users.email : "")}</small></td>
                    <td>${LavishUI.escapeHtml(e.department)}</td>
                    <td>${LavishUI.escapeHtml(e.designation)}</td>
                    <td><span class="status-pill ${e.employee_status}">${LavishUI.escapeHtml(e.employee_status)}</span></td>
                    <td style="display:flex;gap:6px;flex-wrap:wrap;">
                        <button class="btn-lavish btn-outline btn-sm" onclick="AdminERP.openEmployeeDetail('${e.employee_id}')">Details / Salary</button>
                        <button class="btn-lavish btn-silver btn-sm" onclick="AdminApp.lifecycleEmployee('${e.employee_id}', '${e.employee_status === "Active" ? "Suspend" : "Reactivate"}')">${e.employee_status === "Active" ? "Suspend" : "Reactivate"}</button>
                        ${e.employee_status !== "Archived" ? `<button class="btn-lavish btn-silver btn-sm" onclick="AdminApp.lifecycleEmployee('${e.employee_id}', 'Archive')">Archive</button>` : ""}
                    </td>
                </tr>
            `).join("") : `<tr><td colspan="6" class="empty-state">No employees found.</td></tr>`;
            LavishUI.enhanceTable({ tableId: "employeesTable", searchInputId: "empSearch", filterSelectId: "empStatusFilter", filterColIndex: 4, paginationId: "empPager" });
        }
    }

    async function loadModels() {
        const res = await LavishAPI.get("/api/admin/models");
        state.models = res.models || [];
        const mSel = document.getElementById("liftModelSelect");
        if (mSel) {
            mSel.innerHTML = `<option value="">Select Model</option>` + state.models.map((m) =>
                `<option value="${m.model_id}">${LavishUI.escapeHtml(m.model_name)}</option>`
            ).join("");
        }

        const tbody = document.getElementById("modelsTableBody");
        if (tbody) {
            tbody.innerHTML = state.models.map((m) => `
                <tr>
                    <td><strong>${LavishUI.escapeHtml(m.model_name)}</strong></td>
                    <td>${LavishUI.escapeHtml(m.category)}</td>
                    <td>${LavishUI.escapeHtml(m.capacity)}</td>
                    <td>${LavishUI.escapeHtml(m.speed)}</td>
                    <td><input type="number" class="form-control" id="price-${m.model_id}" value="${m.base_price ?? ""}" placeholder="Unset" style="width:140px;"></td>
                    <td>
                        <select class="form-control" id="avail-${m.model_id}" style="width:140px;">
                            ${["Available", "Custom Order", "Discontinued"].map((s) => `<option value="${s}" ${m.availability_status === s ? "selected" : ""}>${s}</option>`).join("")}
                        </select>
                    </td>
                    <td><button class="btn-lavish btn-lime btn-sm" onclick="AdminApp.saveModel('${m.model_id}')">Save</button></td>
                </tr>
            `).join("");
            LavishUI.enhanceTable({ tableId: "modelsTable" });
        }
    }

    async function loadLifts() {
        const res = await LavishAPI.get("/api/admin/lifts");
        state.lifts = res.lifts || [];
        const liftOpts = `<option value="">Select Elevator</option>` + state.lifts.map((l) =>
            `<option value="${l.lift_id}">${LavishUI.escapeHtml(l.lift_name)} (${LavishUI.escapeHtml(l.lift_code || l.lift_model)})</option>`
        ).join("");
        ["instLiftSelect", "amcLift"].forEach((id) => {
            const el = document.getElementById(id);
            if (el) el.innerHTML = liftOpts;
        });

        const tbody = document.getElementById("liftsTableBody");
        if (tbody) {
            tbody.innerHTML = state.lifts.length ? state.lifts.map((l) => `
                <tr>
                    <td><strong>${LavishUI.escapeHtml(l.lift_name)}</strong><br><small>${LavishUI.escapeHtml(l.lift_code || "")}</small></td>
                    <td>${LavishUI.escapeHtml(l.lift_model)}</td>
                    <td>${LavishUI.escapeHtml(l.customers && l.customers.users ? l.customers.users.full_name : "—")}</td>
                    <td>${l.floors}</td>
                    <td>${LavishUI.escapeHtml(l.employees && l.employees.users ? l.employees.users.full_name : "Unassigned")}</td>
                    <td><span class="status-pill ${l.lift_status}">${LavishUI.escapeHtml(l.lift_status)}</span></td>
                    <td><button class="btn-lavish btn-silver btn-sm" onclick="AdminApp.deleteLift('${l.lift_id}')">Delete</button></td>
                </tr>
            `).join("") : `<tr><td colspan="7" class="empty-state">No lifts registered yet.</td></tr>`;
            LavishUI.enhanceTable({ tableId: "liftsTable", searchInputId: "liftSearch", filterSelectId: "liftStatusFilter", filterColIndex: 5, paginationId: "liftPager" });
        }

        const wBody = document.getElementById("warrantyBody");
        if (wBody) {
            wBody.innerHTML = state.lifts.length ? state.lifts.map((l) => `
                <tr>
                    <td>${LavishUI.escapeHtml(l.lift_code || "—")}</td>
                    <td>${LavishUI.escapeHtml(l.lift_name)}</td>
                    <td>${LavishUI.escapeHtml(l.customers && l.customers.users ? l.customers.users.full_name : "—")}</td>
                    <td>${LavishUI.formatDate(l.installation_date)}</td>
                    <td>${LavishUI.formatDate(l.warranty_expiry)}</td>
                    <td><span class="status-pill ${l.safety_certified ? "Active" : "Pending"}">${l.safety_certified ? "Certified" : "Pending Inspection"}</span></td>
                </tr>
            `).join("") : `<tr><td colspan="6" class="empty-state">No registered lifts.</td></tr>`;
        }
    }

    async function loadQuotations() {
        const res = await LavishAPI.get("/api/admin/quotations");
        state.quotations = res.quotations || [];
        const tbody = document.getElementById("quotationsTableBody");
        if (tbody) {
            tbody.innerHTML = state.quotations.length ? state.quotations.map((q) => `
                <tr>
                    <td>${LavishUI.escapeHtml(q.quotation_number || "—")}</td>
                    <td>${LavishUI.escapeHtml(q.requester_name || "—")}<br><small>${LavishUI.escapeHtml(q.requester_email || "")}</small></td>
                    <td>${LavishUI.escapeHtml(q.lift_models ? q.lift_models.model_name : "Custom")}</td>
                    <td style="max-width:200px;white-space:normal;font-size:0.76rem;">${LavishUI.escapeHtml(JSON.stringify(q.requirements || {}))}</td>
                    <td><input type="number" class="form-control" id="qamt-${q.quotation_id}" value="${q.quoted_amount ?? ""}" style="width:120px;"></td>
                    <td>
                        <select class="form-control" id="qst-${q.quotation_id}" style="width:136px;">
                            ${["Pending", "Under Review", "Quoted", "Approved", "Rejected", "Converted"].map((s) => `<option value="${s}" ${q.quotation_status === s ? "selected" : ""}>${s}</option>`).join("")}
                        </select>
                    </td>
                    <td><button class="btn-lavish btn-lime btn-sm" onclick="AdminApp.saveQuotation('${q.quotation_id}')">Update</button></td>
                </tr>
            `).join("") : `<tr><td colspan="7" class="empty-state">No quotation requests yet.</td></tr>`;
            LavishUI.enhanceTable({ tableId: "quotationsTable", searchInputId: "quoteSearch", filterSelectId: "quoteStatusFilter", filterColIndex: 5, paginationId: "quotePager" });
        }
    }

    async function loadComplaints() {
        const res = await LavishAPI.get("/api/admin/complaints");
        state.complaints = res.complaints || [];
        const stages = ["Registered", "Pending", "Assigned", "Accepted", "Technician Dispatched", "Technician Arrived", "Work In Progress", "Awaiting Materials", "Resolved", "Customer Confirmation", "Closed"];
        const tbody = document.getElementById("complaintsTableBody");
        if (tbody) {
            tbody.innerHTML = state.complaints.length ? state.complaints.map((c) => `
                <tr>
                    <td><strong>${LavishUI.escapeHtml(c.complaint_number || "—")}</strong></td>
                    <td>${LavishUI.escapeHtml(c.customers && c.customers.users ? c.customers.users.full_name : "—")}</td>
                    <td>${LavishUI.escapeHtml(c.complaint_title)}<br><small>${LavishUI.escapeHtml(c.category || "")}</small></td>
                    <td><span class="status-pill ${c.priority}">${LavishUI.escapeHtml(c.priority)}</span></td>
                    <td><select class="form-control" id="cemp-${c.complaint_id}" style="width:170px;">${empOptions(c.assigned_employee)}</select></td>
                    <td>
                        <select class="form-control" id="cst-${c.complaint_id}" style="width:165px;">
                            ${stages.map((s) => `<option value="${s}" ${c.complaint_status === s ? "selected" : ""}>${s}</option>`).join("")}
                        </select>
                    </td>
                    <td><button class="btn-lavish btn-lime btn-sm" onclick="AdminApp.saveComplaint('${c.complaint_id}')">Save</button></td>
                </tr>
            `).join("") : `<tr><td colspan="7" class="empty-state">No complaints found.</td></tr>`;
            LavishUI.enhanceTable({ tableId: "complaintsTable", searchInputId: "cmpSearch", filterSelectId: "cmpStatusFilter", filterColIndex: 5, paginationId: "cmpPager" });
        }

        const eBody = document.getElementById("emergencyBody");
        const emps = state.complaints.filter((c) => c.priority === "Emergency");
        if (eBody) {
            eBody.innerHTML = emps.length ? emps.map((c) => `
                <tr>
                    <td>${LavishUI.escapeHtml(c.complaint_number || "—")}</td>
                    <td>${LavishUI.escapeHtml(c.customers && c.customers.users ? c.customers.users.full_name : "—")}</td>
                    <td>${LavishUI.escapeHtml(c.complaint_title)}</td>
                    <td>${LavishUI.escapeHtml(c.employees && c.employees.users ? c.employees.users.full_name : "Unassigned")}</td>
                    <td><span class="status-pill ${c.complaint_status}">${LavishUI.escapeHtml(c.complaint_status)}</span></td>
                    <td>${LavishUI.formatDate(c.created_at)}</td>
                </tr>
            `).join("") : `<tr><td colspan="6" class="empty-state">No emergency complaints active.</td></tr>`;
        }
    }

    async function loadServices() {
        const res = await LavishAPI.get("/api/admin/services");
        state.services = res.services || [];
        const tbody = document.getElementById("servicesTableBody");
        if (tbody) {
            tbody.innerHTML = state.services.length ? state.services.map((s) => `
                <tr>
                    <td>${LavishUI.escapeHtml(s.service_number || "—")}</td>
                    <td>${LavishUI.escapeHtml(s.service_type)}</td>
                    <td>${LavishUI.escapeHtml((s.customers && s.customers.users && s.customers.users.full_name) || s.requester_name || "—")}</td>
                    <td><select class="form-control" id="semp-${s.service_id}" style="width:170px;">${empOptions(s.employee_id)}</select></td>
                    <td>${LavishUI.formatDate(s.scheduled_date)}</td>
                    <td>
                        <select class="form-control" id="sst-${s.service_id}" style="width:140px;">
                            ${["Requested", "Scheduled", "In Progress", "Completed", "Cancelled"].map((st) => `<option value="${st}" ${s.service_status === st ? "selected" : ""}>${st}</option>`).join("")}
                        </select>
                    </td>
                    <td><button class="btn-lavish btn-lime btn-sm" onclick="AdminApp.saveService('${s.service_id}')">Save</button></td>
                </tr>
            `).join("") : `<tr><td colspan="7" class="empty-state">No service requests yet.</td></tr>`;
            LavishUI.enhanceTable({ tableId: "servicesTable", searchInputId: "srvSearch", filterSelectId: "srvStatusFilter", filterColIndex: 5, paginationId: "srvPager" });
        }

        const histBody = document.getElementById("serviceHistoryBody");
        const completed = state.services.filter((s) => s.service_status === "Completed");
        if (histBody) {
            histBody.innerHTML = completed.length ? completed.map((s) => `
                <tr>
                    <td>${LavishUI.escapeHtml(s.service_number || "—")}</td>
                    <td>${LavishUI.escapeHtml(s.service_type)}</td>
                    <td>${LavishUI.escapeHtml((s.customers && s.customers.users && s.customers.users.full_name) || s.requester_name || "—")}</td>
                    <td>${LavishUI.escapeHtml(s.employees && s.employees.users ? s.employees.users.full_name : "—")}</td>
                    <td>${LavishUI.formatDate(s.completed_date || s.updated_at)}</td>
                </tr>
            `).join("") : `<tr><td colspan="5" class="empty-state">No completed services yet.</td></tr>`;
        }
    }

    async function loadInvoicesAndPayments() {
        const [invRes, payRes] = await Promise.all([
            LavishAPI.get("/api/admin/invoices"),
            LavishAPI.get("/api/payments")
        ]);
        state.invoices = invRes.invoices || [];
        state.payments = payRes.payments || [];
        const fmt = (n) => (global.LavishERP ? LavishERP.formatInr(n) : LavishUI.formatCurrency(n));

        const invBody = document.getElementById("invoicesTableBody");
        if (invBody) {
            invBody.innerHTML = state.invoices.length ? state.invoices.map((i) => `
                <tr>
                    <td><strong>${LavishUI.escapeHtml(i.invoice_number)}</strong></td>
                    <td>${LavishUI.escapeHtml(i.customers && i.customers.users ? i.customers.users.full_name : "—")}</td>
                    <td>${LavishUI.escapeHtml(i.invoice_type)}</td>
                    <td>${fmt(i.total_amount)}</td>
                    <td>${LavishUI.formatDate(i.due_date)}</td>
                    <td><span class="status-pill ${i.payment_status}">${LavishUI.escapeHtml(i.payment_status)}</span></td>
                    <td><button class="btn-lavish btn-outline btn-sm" onclick="AdminERP.printInvoice('${i.invoice_id}')">PDF</button></td>
                </tr>
            `).join("") : `<tr><td colspan="7" class="empty-state">No invoices generated yet.</td></tr>`;
            LavishUI.enhanceTable({ tableId: "invoicesTable", searchInputId: "invSearch", filterSelectId: "invStatusFilter", filterColIndex: 5, paginationId: "invPager" });
        }

        const outBody = document.getElementById("outstandingBody");
        const unpaid = state.invoices.filter((i) => ["Unpaid", "Pending", "Overdue"].includes(i.payment_status));
        if (outBody) {
            outBody.innerHTML = unpaid.length ? unpaid.map((i) => `
                <tr>
                    <td>${LavishUI.escapeHtml(i.invoice_number)}</td>
                    <td>${LavishUI.escapeHtml(i.customers && i.customers.users ? i.customers.users.full_name : "—")}</td>
                    <td>${LavishUI.formatDate(i.due_date)}</td>
                    <td>${fmt(i.total_amount)}</td>
                    <td><span class="status-pill ${i.payment_status}">${LavishUI.escapeHtml(i.payment_status)}</span></td>
                </tr>
            `).join("") : `<tr><td colspan="5" class="empty-state">No outstanding invoices.</td></tr>`;
        }

        const payBody = document.getElementById("paymentsTableBody");
        if (payBody) {
            payBody.innerHTML = state.payments.length ? state.payments.map((p) => `
                <tr>
                    <td>${LavishUI.escapeHtml(p.transaction_reference || p.payment_id.slice(0, 8))}</td>
                    <td>${LavishUI.escapeHtml(p.invoices ? p.invoices.invoice_number : "—")}</td>
                    <td>${fmt(p.amount)}</td>
                    <td>${LavishUI.escapeHtml(p.payment_method)}</td>
                    <td><span class="status-pill ${p.payment_status}">${LavishUI.escapeHtml(p.payment_status)}</span></td>
                    <td>${LavishUI.formatDate(p.verified_at || p.created_at)}</td>
                </tr>
            `).join("") : `<tr><td colspan="6" class="empty-state">No payments recorded yet.</td></tr>`;
            LavishUI.enhanceTable({ tableId: "paymentsTable", searchInputId: "paySearch", filterSelectId: "payStatusFilter", filterColIndex: 4, paginationId: "payPager" });
        }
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
        const fmt = (n) => (global.LavishERP ? LavishERP.formatInr(n) : LavishUI.formatCurrency(n));

        document.getElementById("reportMetricsGrid").innerHTML = `
            <div class="kpi-card"><span>Customer Growth</span><strong>${sum.customerGrowthCount ?? 0}</strong></div>
            <div class="kpi-card"><span>Lift Installations</span><strong>${sum.liftInstallationsCount ?? 0}</strong></div>
            <div class="kpi-card"><span>Completed Services</span><strong>${sum.completedServices ?? 0} / ${sum.totalServices ?? 0}</strong></div>
            <div class="kpi-card"><span>Complaints Resolved</span><strong>${sum.resolvedComplaints ?? 0} / ${sum.totalComplaints ?? 0}</strong></div>
            <div class="kpi-card"><span>Verified Revenue</span><strong>${fmt(sum.revenueTotal || 0)}</strong></div>
            <div class="kpi-card"><span>Outstanding Invoices</span><strong>${fmt(sum.outstandingAmount || 0)}</strong></div>
            <div class="kpi-card"><span>Verified Payments</span><strong>${sum.verifiedPaymentsCount ?? 0}</strong></div>
            <div class="kpi-card"><span>Quotation Conversion</span><strong>${sum.quotationConversionRate ?? 0}%</strong></div>
        `;

        const perf = res.employeePerformance || [];
        document.getElementById("reportPerfBody").innerHTML = perf.length ? perf.map((p) => `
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
        state.settings = s;
        document.getElementById("setCompanyName").value = s.company_name || "";
        document.getElementById("setSupportEmail").value = s.support_email || "";
        document.getElementById("setSupportPhone").value = s.support_phone || "";
        document.getElementById("setGst").value = s.gst_number || "";
        document.getElementById("setAddress").value = s.office_address || "";
        if (document.getElementById("setTimezone")) document.getElementById("setTimezone").value = s.timezone || "Asia/Kolkata";
        if (document.getElementById("setRetentionDays")) document.getElementById("setRetentionDays").value = s.location_retention_days || 90;
        const ap = s.attendance_policy || {};
        if (document.getElementById("polReqGpsField")) document.getElementById("polReqGpsField").checked = Boolean(ap.require_gps_for_field);
        if (document.getElementById("polReqSelfie")) document.getElementById("polReqSelfie").checked = Boolean(ap.require_selfie);
        if (document.getElementById("polStrictGeofence")) document.getElementById("polStrictGeofence").checked = Boolean(ap.geofence_strict);

        const msgs = msgRes.messages || [];
        document.getElementById("contactMsgBody").innerHTML = msgs.length ? msgs.map((m) => `
            <tr>
                <td>${LavishUI.escapeHtml(m.name)}</td>
                <td>${LavishUI.escapeHtml(m.email)}</td>
                <td>${LavishUI.escapeHtml(m.subject)}</td>
                <td style="max-width:220px;white-space:normal;">${LavishUI.escapeHtml(m.message)}</td>
                <td><span class="status-pill ${m.status}">${LavishUI.escapeHtml(m.status)}</span></td>
                <td><button class="btn-lavish btn-outline btn-sm" onclick="AdminApp.markMsgReplied('${m.message_id}')">Mark Replied</button></td>
            </tr>
        `).join("") : `<tr><td colspan="6" class="empty-state">No contact messages yet.</td></tr>`;

        const logs = logRes.logs || [];
        state.logs = logs;
        document.getElementById("activityLogBody").innerHTML = logs.length ? logs.map((l) => `
            <tr>
                <td>${new Date(l.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</td>
                <td>${LavishUI.escapeHtml(l.users ? l.users.full_name : "System")}</td>
                <td>${LavishUI.escapeHtml(l.action)}</td>
                <td>${LavishUI.escapeHtml(l.entity_type)}</td>
                <td style="max-width:240px;white-space:normal;font-size:0.75rem;">${LavishUI.escapeHtml(JSON.stringify(l.details || {}))}</td>
            </tr>
        `).join("") : `<tr><td colspan="5" class="empty-state">No activity logs yet.</td></tr>`;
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
            loadInvoicesAndPayments(),
            loadReports(),
            loadSettingsAndLogs()
        ]);
        if (global.AdminERP && typeof global.AdminERP.loadExtended === "function") {
            await global.AdminERP.loadExtended();
        }
    }

    // Bind core navigation & controls
    document.querySelectorAll("#adminMenu button[data-section]").forEach((btn) => {
        btn.addEventListener("click", () => switchSection(btn.getAttribute("data-section")));
    });
    document.querySelectorAll("[data-jump]").forEach((b) => {
        b.addEventListener("click", () => switchSection(b.getAttribute("data-jump")));
    });
    document.getElementById("adminLogoutBtn").addEventListener("click", () => LavishAuth.logout());
    const dropLogout = document.getElementById("dropLogoutBtn");
    if (dropLogout) dropLogout.addEventListener("click", () => LavishAuth.logout());
    document.getElementById("notifBellBtn").addEventListener("click", () => switchSection("notifications"));

    const presetSel = document.getElementById("dashDatePreset");
    if (presetSel) {
        presetSel.addEventListener("change", () => {
            const isCustom = presetSel.value === "custom";
            document.getElementById("dashCustomStart").style.display = isCustom ? "inline-block" : "none";
            document.getElementById("dashCustomEnd").style.display = isCustom ? "inline-block" : "none";
        });
    }
    const applyBtn = document.getElementById("btnApplyDashFilter");
    if (applyBtn) applyBtn.addEventListener("click", loadOverview);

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
            LavishUI.toast("Customer created cleanly.", "success");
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
                alt_phone: document.getElementById("empAltPhone")?.value.trim(),
                dob: document.getElementById("empDob")?.value || null,
                gender: document.getElementById("empGender")?.value || null,
                city: document.getElementById("empCity")?.value.trim(),
                state: document.getElementById("empState")?.value.trim(),
                pincode: document.getElementById("empPincode")?.value.trim(),
                residential_address: document.getElementById("empAddress")?.value.trim(),
                emergency_contact_name: document.getElementById("empEmergencyName")?.value.trim(),
                emergency_contact_phone: document.getElementById("empEmergencyPhone")?.value.trim(),
                blood_group: document.getElementById("empBloodGroup")?.value.trim(),
                department: document.getElementById("empDept").value.trim(),
                designation: document.getElementById("empDesig").value.trim(),
                role: document.getElementById("empRole").value,
                employment_type: document.getElementById("empType")?.value || "Full-Time",
                joining_date: document.getElementById("empJoinDate")?.value || null,
                reporting_manager_id: document.getElementById("empManagerSelect")?.value || null,
                shift_id: document.getElementById("empShiftSelect")?.value || null,
                work_location_id: document.getElementById("empLocSelect")?.value || null,
                skills: document.getElementById("empSkills")?.value.trim(),
                experience_years: document.getElementById("empExperience")?.value || 0,
                basic_salary: document.getElementById("empSalary").value,
                hra: document.getElementById("empHra")?.value || 0,
                travel_allowance: document.getElementById("empTravelAll")?.value || 0,
                overtime_rate_hr: document.getElementById("empOtRate")?.value || 0
            });
            e.target.reset();
            LavishUI.toast("Employee account provisioned & password-setup invite emailed.", "success");
            await Promise.all([loadEmployees(), loadOverview()]);
        } catch (err) { LavishUI.toast(err.message, "error"); }
    });

    document.getElementById("createLiftForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const modelId = document.getElementById("liftModelSelect").value;
        const model = state.models.find((m) => m.model_id === modelId);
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
            LavishUI.toast("Elevator registered cleanly.", "success");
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
            LavishUI.toast("Service assignment scheduled.", "success");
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
                discount_amount: Number(document.getElementById("invDiscount")?.value || 0),
                due_date: document.getElementById("invDueDate").value,
                description: document.getElementById("invDesc").value.trim()
            });
            e.target.reset();
            LavishUI.toast("Tax invoice generated & customer notified.", "success");
            await Promise.all([loadInvoicesAndPayments(), loadOverview()]);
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
                office_address: document.getElementById("setAddress").value.trim(),
                timezone: document.getElementById("setTimezone")?.value.trim() || "Asia/Kolkata",
                location_retention_days: Number(document.getElementById("setRetentionDays")?.value || 90),
                attendance_policy: {
                    require_gps_for_field: Boolean(document.getElementById("polReqGpsField")?.checked),
                    require_selfie: Boolean(document.getElementById("polReqSelfie")?.checked),
                    geofence_strict: Boolean(document.getElementById("polStrictGeofence")?.checked)
                }
            });
            LavishUI.toast("Company settings & attendance policies updated.", "success");
        } catch (err) { LavishUI.toast(err.message, "error"); }
    });

    document.getElementById("btnRunReport").addEventListener("click", loadReports);
    document.getElementById("btnMarkAllRead").addEventListener("click", async () => {
        await LavishNotifications.markAllRead();
        LavishUI.toast("All notifications marked read.", "success");
    });

    global.AdminApp = {
        switchSection,
        loadOverview,
        loadEmployees,
        loadCustomers,
        loadLifts,
        loadComplaints,
        loadServices,
        loadInvoicesAndPayments,
        activateAmc: async (id) => {
            await LavishAPI.patch(`/api/admin/customers/${id}`, { amc_status: "Active", amc_plan: "Comprehensive" });
            LavishUI.toast("Customer AMC activated.", "success");
            loadCustomers();
        },
        deleteCustomer: async (id) => {
            if (!LavishUI.confirmAction("Delete customer record?")) return;
            await LavishAPI.del(`/api/admin/customers/${id}`);
            loadCustomers();
        },
        lifecycleEmployee: async (id, action) => {
            const reason = window.prompt(`Reason to ${action} employee:`);
            if (reason === null) return;
            await LavishAPI.post(`/api/admin/employees/${id}/lifecycle`, { action, reason });
            LavishUI.toast(`Employee status updated (${action}).`, "success");
            await Promise.all([loadEmployees(), loadOverview()]);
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
            loadComplaints();
            loadOverview();
        },
        saveService: async (id) => {
            const emp = document.getElementById(`semp-${id}`).value;
            const st = document.getElementById(`sst-${id}`).value;
            await LavishAPI.patch(`/api/admin/services/${id}`, { employee_id: emp || null, service_status: st });
            LavishUI.toast("Service updated.", "success");
            loadServices();
            loadOverview();
        },
        markMsgReplied: async (id) => {
            await LavishAPI.patch(`/api/admin/contact-messages/${id}`, { status: "Replied" });
            loadSettingsAndLogs();
        }
    };

    document.addEventListener("lavish:themechange", () => renderCharts());

    document.addEventListener("DOMContentLoaded", async () => {
        const session = await LavishAuth.requireAuth(["Administrator"]);
        if (!session) return;
        state.user = session.user;

        document.getElementById("adminName").textContent = session.user.full_name;
        document.getElementById("adminEmail").textContent = session.user.email;
        document.getElementById("adminRoleBadge").textContent = session.user.role;
        document.getElementById("adminAvatar").textContent = (session.user.full_name || "A")[0].toUpperCase();
        if (global.LavishERP) global.LavishERP.initGlobalSearch(switchSection);

        await LavishNotifications.init(session.user, (list) => {
            const unread = list.filter((n) => !n.is_read).length;
            document.getElementById("notifBadge").textContent = unread;
            document.getElementById("adminNotifList").innerHTML = list.length ? list.map((n) => `
                <div style="padding:12px;border-bottom:1px solid var(--d-border);display:flex;justify-content:space-between;">
                    <div><strong>${LavishUI.escapeHtml(n.title)}</strong><p style="font-size:0.84rem;color:var(--d-muted);">${LavishUI.escapeHtml(n.message)}</p></div>
                    <small style="color:var(--d-muted);">${LavishUI.formatDate(n.created_at)}</small>
                </div>
            `).join("") : '<div class="empty-state">No notifications.</div>';
        });

        await loadAll().catch((err) => LavishUI.toast(err.message, "error"));

        if (global.LavishRealtime) {
            global.LavishRealtime.subscribeTables(
                "lavish-admin-live-erp",
                [
                    { table: "complaints" },
                    { table: "services" },
                    { table: "attendance" },
                    { table: "attendance_corrections" },
                    { table: "leave_requests" },
                    { table: "installations" },
                    { table: "quotation_requests" },
                    { table: "material_requests" },
                    { table: "payments" }
                ],
                () => {
                    loadOverview();
                    if (global.AdminERP && typeof global.AdminERP.loadAttendanceLive === "function") {
                        global.AdminERP.loadAttendanceLive();
                    }
                }
            );
        }

        if (window.location.hash) {
            const target = window.location.hash.replace("#", "");
            if (document.getElementById(`sec-${target}`)) switchSection(target);
        }
    });
})(window);
