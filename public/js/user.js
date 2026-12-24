/**
 * LAVISH Customer Enterprise Portal Controller (user.js)
 * Connects Customer Overview, Registered Lifts, 14-Stage Installation Tracker,
 * 3D Configurator Link & Saved Configs, AMC Contracts, Complaints (8 categories + Rescue Advisory),
 * Razorpay Invoices & Branded PDF Invoices, Feedback, Announcements, Chat & Notification Preferences.
 */
(function (global) {
    let dashData = null;
    const SECTION_ALIASES = {
        billing: "invoices",
        payments: "invoices",
        support: "chat"
    };
    const SECTION_TITLES = {
        overview: "Customer Overview",
        lifts: "My Elevators",
        installations: "14-Stage Installation Tracker",
        customize: "3D Saved Configurations",
        quotations: "Project Quotations",
        services: "Maintenance Visits",
        amc: "AMC Contracts",
        complaints: "Complaints & Emergency Rescue",
        feedback: "Ratings & Feedback",
        invoices: "Invoices & Payments",
        documents: "Documents & Certificates",
        announcements: "Service Announcements",
        chat: "Support Chat Desk",
        notifications: "Notifications & Preferences",
        profile: "Building & Account Profile"
    };

    const fmtInr = (v) => (global.LavishERP ? LavishERP.formatInr(v) : LavishUI.formatCurrency(v));

    function istGreeting(name) {
        const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hour12: false }).format(new Date()));
        const prefix = hour < 12 ? "Good Morning" : (hour < 17 ? "Good Afternoon" : "Good Evening");
        return `${prefix}, ${name}`;
    }

    function switchSection(rawName) {
        const name = SECTION_ALIASES[rawName] || rawName;
        const target = document.getElementById(`sec-${name}`) ? name : "overview";
        document.querySelectorAll("#custMenu button[data-section]").forEach((b) => {
            b.classList.toggle("active", b.getAttribute("data-section") === target);
        });
        document.querySelectorAll(".dash-section").forEach((sec) => {
            sec.classList.toggle("active", sec.id === `sec-${target}`);
        });
        if (global.LavishERP) LavishERP.setBreadcrumb(SECTION_TITLES[target] || "Dashboard");
        document.getElementById("custSidebar").classList.remove("open");
    }

    function openEmergencyMode() {
        switchSection("complaints");
        const cat = document.getElementById("cmpCategory");
        const prio = document.getElementById("cmpPriority");
        if (cat) cat.value = "Emergency Rescue Required";
        if (prio) prio.value = "Emergency";
        syncEmergencyAdvisory();
        document.getElementById("cmpTitle")?.focus();
    }

    function syncEmergencyAdvisory() {
        const cat = document.getElementById("cmpCategory")?.value || "";
        const prio = document.getElementById("cmpPriority")?.value || "";
        const box = document.getElementById("cmpEmergencyAdvisory");
        if (!box) return;
        const show = prio === "Emergency" || cat === "Emergency Rescue Required" || cat === "Elevator Stopped Between Floors";
        box.style.display = show ? "block" : "none";
    }

    function renderInstallations(installations = []) {
        const wrap = document.getElementById("custInstallationsContainer");
        const mini = document.getElementById("custOverviewInstallCard");

        if (!installations.length) {
            if (wrap) wrap.innerHTML = `<div class="empty-state">No active elevator installation trackers linked to this account yet.</div>`;
            if (mini) mini.innerHTML = `<p style="color:var(--d-muted);font-size:0.88rem;">All registered lifts have completed commissioning or no new installation is in progress.</p>`;
            return;
        }

        const primary = installations[0];
        if (mini) {
            mini.innerHTML = `
                <div style="padding:10px 0;">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                        <strong>${LavishUI.escapeHtml(primary.lifts?.lift_name || "Elevator Project")}</strong>
                        <span class="status-pill Active">Stage ${primary.current_stage}/14 (${primary.progress_pct || 0}%)</span>
                    </div>
                    <div style="font-size:0.88rem;color:var(--d-info);font-weight:600;margin-bottom:6px;">${LavishUI.escapeHtml(primary.stage_name || "")}</div>
                    <div style="height:8px;background:var(--d-surface-alt);border-radius:99px;overflow:hidden;border:1px solid var(--d-border);">
                        <div style="height:100%;width:${Math.min(100, Number(primary.progress_pct || 0))}%;background:linear-gradient(90deg,var(--d-info),var(--d-success));"></div>
                    </div>
                    <div style="margin-top:8px;font-size:0.78rem;color:var(--d-muted);">Lead Engineer: ${LavishUI.escapeHtml(primary.employees?.users?.full_name || "To Be Assigned")} · Target Handover: ${primary.target_handover ? LavishUI.formatDate(primary.target_handover) : "—"}</div>
                </div>`;
        }

        const STAGES = [
            "1. Enquiry", "2. Site Inspect", "3. Quote Sent", "4. Approved", "5. Design Final",
            "6. Manufacturing", "7. Dispatch", "8. Site Prep", "9. Mechanical", "10. Electrical",
            "11. Commissioning", "12. Safety Audit", "13. Handover", "14. AMC Active"
        ];

        if (wrap) {
            wrap.innerHTML = installations.map((inst) => {
                const cur = Number(inst.current_stage || 1);
                const chips = STAGES.map((label, idx) => {
                    const num = idx + 1;
                    const cls = num < cur ? "done" : (num === cur ? "current" : "");
                    return `<span class="stage-chip ${cls}">${label}</span>`;
                }).join("");
                const timeline = (inst.timeline || []).slice(0, 6).map((t) => `
                    <div style="padding:8px 10px;border-left:3px solid var(--d-info);background:var(--d-surface-alt);border-radius:8px;margin-top:6px;">
                        <div style="display:flex;justify-content:space-between;font-size:0.8rem;">
                            <strong>Stage ${t.stage_number}: ${LavishUI.escapeHtml(t.stage_name)}</strong>
                            <span style="color:var(--d-muted);">${LavishUI.formatDate(t.created_at)}</span>
                        </div>
                        ${t.notes ? `<div style="font-size:0.82rem;margin-top:3px;">${LavishUI.escapeHtml(t.notes)}</div>` : ""}
                        ${t.document_url ? `<a href="${LavishUI.escapeHtml(t.document_url)}" target="_blank" rel="noopener" style="font-size:0.78rem;color:var(--d-info);">View Inspection / Certificate Document</a>` : ""}
                    </div>`).join("");
                return `
                    <div style="padding:16px;border:1px solid var(--d-border);border-radius:14px;margin-bottom:16px;">
                        <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;">
                            <div>
                                <strong style="font-size:1rem;">${LavishUI.escapeHtml(inst.lifts?.lift_name || "Elevator")}</strong>
                                <span style="font-size:0.82rem;color:var(--d-muted);margin-left:8px;">${LavishUI.escapeHtml(inst.lifts?.lift_model || "")}</span>
                            </div>
                            <div>
                                <span class="status-pill ${inst.lifts?.safety_certified ? "Active" : "Pending"}">${inst.lifts?.safety_certified ? "Safety Certified" : "In Progress"}</span>
                                <span class="status-pill Active">${inst.progress_pct || 0}% Complete</span>
                            </div>
                        </div>
                        <div class="stage-track">${chips}</div>
                        ${timeline || `<p style="font-size:0.82rem;color:var(--d-muted);margin-top:8px;">Stage updates will stream here live.</p>`}
                    </div>`;
            }).join("");
        }
    }

    async function loadDashboard() {
        const res = await LavishAPI.get("/api/customer/dashboard");
        dashData = res;
        const user = res.user || {};
        const cust = res.customer || {};

        document.getElementById("custName").textContent = user.full_name || "Customer";
        document.getElementById("custAvatar").textContent = (user.full_name || "C")[0].toUpperCase();
        document.getElementById("custGreeting").textContent = istGreeting(user.full_name || "Customer");
        document.getElementById("custCodeLine").textContent = `Customer Code: ${cust.customer_code || "LAV-CUST"} · ${cust.building_name || "Building Account"}`;
        document.getElementById("custCodeBadge").textContent = cust.customer_code || "LAV-CUST";

        const lifts = res.lifts || [];
        const complaints = res.complaints || [];
        const services = res.services || [];
        const invoices = res.invoices || [];
        const amcContracts = res.amcContracts || [];
        const installations = res.installations || [];

        const dueSum = invoices.filter((i) => i.payment_status !== "Paid").reduce((s, i) => s + Number(i.total_amount || 0), 0);
        const paidSum = invoices.filter((i) => i.payment_status === "Paid").reduce((s, i) => s + Number(i.total_amount || 0), 0);
        const activeAmc = amcContracts.filter((a) => a.status === "Active").length || lifts.filter((l) => l.amc_status === "Active").length;

        document.getElementById("kpiCustLifts").textContent = lifts.length;
        document.getElementById("kpiCustInstall").textContent = installations.length ? `${installations[0].current_stage}/14 Stage` : "Commissioned";
        document.getElementById("kpiCustComplaints").textContent = complaints.filter((c) => !["Resolved", "Closed"].includes(c.complaint_status)).length;
        document.getElementById("kpiCustAmc").textContent = activeAmc ? `${activeAmc} Active` : (cust.amc_status || "Inactive");
        document.getElementById("kpiCustDue").textContent = dueSum > 0 ? `${fmtInr(dueSum)} Due` : `${fmtInr(paidSum)} Paid`;

        if (global.LavishERP) {
            LavishERP.renderChart("custOverviewChart", "bar",
                ["Elevators", "Services", "Open Tickets", "AMC Contracts", "Invoices"],
                [{
                    label: "Account Summary",
                    data: [lifts.length, services.length, complaints.length, amcContracts.length, invoices.length],
                    backgroundColor: ["#102A43", "#2563EB", "#D97706", "#16A34A", "#B87345"]
                }]
            );
        }

        renderInstallations(installations);

        // Overview recent merged rows
        const recent = [
            ...services.slice(0, 4).map((s) => ({ ref: s.service_number || "SVC", type: s.service_type, lift: s.lifts?.lift_name || "—", date: s.scheduled_date || s.created_at, status: s.service_status })),
            ...complaints.slice(0, 4).map((c) => ({ ref: c.complaint_number || "CMP", type: c.category || "Complaint", lift: c.lifts?.lift_name || "—", date: c.created_at, status: c.complaint_status }))
        ].slice(0, 6);
        document.getElementById("custOverviewRecent").innerHTML = recent.length
            ? recent.map((r) => `<tr><td><strong>${LavishUI.escapeHtml(r.ref)}</strong></td><td>${LavishUI.escapeHtml(r.type)}</td><td>${LavishUI.escapeHtml(r.lift)}</td><td>${LavishUI.formatDate(r.date)}</td><td><span class="status-pill ${r.status}">${LavishUI.escapeHtml(r.status)}</span></td></tr>`).join("")
            : `<tr><td colspan="5" class="empty-state">No recent service or ticket activity.</td></tr>`;

        // Lifts table + selectors
        const liftOpts = lifts.map((l) => `<option value="${l.lift_id}">${LavishUI.escapeHtml(l.lift_name)} (${LavishUI.escapeHtml(l.lift_model)})</option>`).join("");
        ["svcLiftSelect", "cmpLiftSelect", "docLiftSelect"].forEach((sid) => {
            const el = document.getElementById(sid);
            if (el) {
                const firstOpt = el.querySelector("option")?.outerHTML || '<option value="">Select Elevator</option>';
                el.innerHTML = firstOpt + liftOpts;
            }
        });

        document.getElementById("custLiftsBody").innerHTML = lifts.length ? lifts.map((l) => `
            <tr>
                <td><code>${LavishUI.escapeHtml(l.lift_code || "—")}</code></td>
                <td><strong>${LavishUI.escapeHtml(l.lift_name)}</strong><br><small>${LavishUI.escapeHtml(l.lift_model)}</small></td>
                <td>${l.floors || "—"} Fl · ${l.capacity_kg || "—"} kg</td>
                <td><span class="status-pill ${l.safety_certified ? "Active" : "Pending"}">${l.safety_certified ? "Certified" : "Pending"}</span></td>
                <td><span class="status-pill ${l.lift_status}">${LavishUI.escapeHtml(l.lift_status)}</span></td>
                <td><span class="status-pill ${l.amc_status}">${LavishUI.escapeHtml(l.amc_status || "Inactive")}</span><br><small>${l.warranty_expiry ? `Warr: ${LavishUI.formatDate(l.warranty_expiry)}` : ""}</small></td>
                <td>${LavishUI.escapeHtml(l.employees?.users?.full_name || "Unassigned")}</td>
            </tr>`).join("") : `<tr><td colspan="7" class="empty-state">No elevators registered yet.</td></tr>`;

        // Saved 3D Configs
        const cfgs = res.customizations || [];
        document.getElementById("custConfigsBody").innerHTML = cfgs.length ? cfgs.map((c) => `
            <tr>
                <td><strong>${LavishUI.escapeHtml(c.config_name || "Custom Cabin")}</strong></td>
                <td>${LavishUI.escapeHtml(c.lift_models?.model_name || "LAVISH Series")}</td>
                <td>${LavishUI.escapeHtml(c.wall_material)}</td>
                <td>${LavishUI.escapeHtml(c.floor_material)} / ${LavishUI.escapeHtml(c.ceiling_design)}</td>
                <td>${c.estimated_price ? fmtInr(c.estimated_price) : "Custom Estimate"}</td>
                <td>${LavishUI.formatDate(c.created_at)}</td>
                <td style="white-space:nowrap;">
                    <button type="button" class="btn-lavish btn-lime btn-sm" onclick="CustApp.quoteCustom('${c.customization_id}')">Request Quote</button>
                    <button type="button" class="btn-lavish btn-silver btn-sm" onclick="CustApp.deleteCustom('${c.customization_id}')">Remove</button>
                </td>
            </tr>`).join("") : `<tr><td colspan="7" class="empty-state">No saved 3D configurations. Explore the 3D Showroom Studio to create one.</td></tr>`;

        // Quotations
        const quotes = res.quotations || [];
        document.getElementById("custQuotesBody").innerHTML = quotes.length ? quotes.map((q) => `
            <tr>
                <td><code>${LavishUI.escapeHtml(q.quotation_number || "—")}</code></td>
                <td>${LavishUI.escapeHtml(q.lift_models?.model_name || "Custom")}</td>
                <td>${q.floors || "—"} Fl · ${LavishUI.escapeHtml(q.building_type || "")}</td>
                <td><strong>${q.quoted_amount ? fmtInr(q.quoted_amount) : "Pending Estimation"}</strong></td>
                <td><span class="status-pill ${q.quotation_status}">${LavishUI.escapeHtml(q.quotation_status)}</span></td>
                <td>${LavishUI.escapeHtml(q.admin_notes || "—")}</td>
            </tr>`).join("") : `<tr><td colspan="6" class="empty-state">No quotations requested yet.</td></tr>`;

        // Services
        document.getElementById("custServicesBody").innerHTML = services.length ? services.map((s) => `
            <tr>
                <td><code>${LavishUI.escapeHtml(s.service_number || "—")}</code></td>
                <td>${LavishUI.escapeHtml(s.service_type)}</td>
                <td>${LavishUI.escapeHtml(s.lifts?.lift_name || "General")}</td>
                <td>${LavishUI.formatDate(s.scheduled_date)}</td>
                <td>${LavishUI.escapeHtml(s.employees?.users?.full_name || "Assigning")}</td>
                <td><span class="status-pill ${s.service_status}">${LavishUI.escapeHtml(s.service_status)}</span></td>
                <td>${LavishUI.escapeHtml(s.service_notes || "—")}</td>
            </tr>`).join("") : `<tr><td colspan="7" class="empty-state">No service visits scheduled.</td></tr>`;
        LavishUI.enhanceTable({ tableId: "custServicesTable", searchInputId: "custSvcSearch", paginationId: "custSvcPager" });

        // AMC Contracts
        document.getElementById("custAmcBody").innerHTML = amcContracts.length ? amcContracts.map((a) => `
            <tr>
                <td><code>${LavishUI.escapeHtml(a.amc_number || "AMC")}</code></td>
                <td>${LavishUI.escapeHtml(a.lifts?.lift_name || "All Registered Lifts")}</td>
                <td>${LavishUI.escapeHtml(a.contract_type || a.plan_type || "Comprehensive")}</td>
                <td>${LavishUI.formatDate(a.start_date)}</td>
                <td>${LavishUI.formatDate(a.expiry_date || a.end_date)}</td>
                <td>${fmtInr(a.contract_value || 0)}</td>
                <td><span class="status-pill ${a.status}">${LavishUI.escapeHtml(a.status)}</span></td>
            </tr>`).join("") : `<tr><td colspan="7" class="empty-state">No active AMC records found. Click Request AMC Renewal to enroll.</td></tr>`;

        // Complaints (10-stage + confirm resolution)
        document.getElementById("custComplaintsBody").innerHTML = complaints.length ? complaints.map((c) => `
            <tr>
                <td><code>${LavishUI.escapeHtml(c.complaint_number || "CMP")}</code></td>
                <td><strong>${LavishUI.escapeHtml(c.complaint_title)}</strong><br><small>${LavishUI.escapeHtml(c.category || "")}</small></td>
                <td><span class="status-pill ${c.priority}">${LavishUI.escapeHtml(c.priority)}</span></td>
                <td><span class="status-pill ${c.complaint_status}">${LavishUI.escapeHtml(c.complaint_status)}</span></td>
                <td>${LavishUI.escapeHtml(c.employees?.users?.full_name || "Dispatching")}</td>
                <td>
                    ${c.resolution_notes ? `<div style="font-size:0.8rem;">${LavishUI.escapeHtml(c.resolution_notes)}</div>` : "—"}
                    ${c.complaint_status === "Resolved" && !c.customer_confirmed
                        ? `<button type="button" class="btn-lavish btn-lime btn-sm" style="margin-top:4px;" onclick="CustApp.confirmComplaintResolution('${c.complaint_id}')">Confirm Resolution</button>`
                        : ""}
                </td>
            </tr>`).join("") : `<tr><td colspan="6" class="empty-state">No complaints filed.</td></tr>`;
        LavishUI.enhanceTable({ tableId: "custComplaintsTable", searchInputId: "custCmpSearch", filterSelectId: "custCmpStatusFilter", filterColIndex: 3, paginationId: "custCmpPager" });

        // Feedback targets + list
        const fbSel = document.getElementById("fbTargetSelect");
        if (fbSel) {
            fbSel.innerHTML = `<option value="">General Service Experience</option>` +
                services.map((s) => `<option value="svc:${s.service_id}">Service ${LavishUI.escapeHtml(s.service_number || "")} (${LavishUI.escapeHtml(s.service_type)})</option>`).join("") +
                complaints.map((c) => `<option value="cmp:${c.complaint_id}">Ticket ${LavishUI.escapeHtml(c.complaint_number || "")}: ${LavishUI.escapeHtml(c.complaint_title)}</option>`).join("");
        }
        const feedback = res.feedback || [];
        document.getElementById("custFeedbackBody").innerHTML = feedback.length ? feedback.map((f) => `
            <tr><td>${LavishUI.formatDate(f.created_at)}</td><td><strong>${f.rating} / 5</strong></td><td>${LavishUI.escapeHtml(f.comments || "—")}</td><td><span class="status-pill Active">Recorded</span></td></tr>`).join("")
            : `<tr><td colspan="4" class="empty-state">No feedback submitted yet.</td></tr>`;

        // Invoices + PDF Print
        document.getElementById("custInvoicesBody").innerHTML = invoices.length ? invoices.map((inv) => `
            <tr>
                <td><code>${LavishUI.escapeHtml(inv.invoice_number)}</code></td>
                <td>${LavishUI.escapeHtml(inv.invoice_type)}</td>
                <td>${LavishUI.escapeHtml(inv.description || "Elevator Services")}</td>
                <td><strong>${fmtInr(inv.total_amount)}</strong></td>
                <td>${inv.due_date ? LavishUI.formatDate(inv.due_date) : "—"}</td>
                <td><span class="status-pill ${inv.payment_status}">${LavishUI.escapeHtml(inv.payment_status)}</span></td>
                <td style="white-space:nowrap;">
                    ${inv.payment_status !== "Paid"
                        ? `<button type="button" class="btn-lavish btn-lime btn-sm" onclick="CustApp.payInvoice('${inv.invoice_id}')">Pay Now</button>`
                        : ""}
                    <button type="button" class="btn-lavish btn-outline btn-sm" onclick="CustApp.printInvoicePdf('${inv.invoice_id}')">PDF</button>
                </td>
            </tr>`).join("") : `<tr><td colspan="7" class="empty-state">No invoices generated yet.</td></tr>`;
        LavishUI.enhanceTable({ tableId: "custInvoicesTable", searchInputId: "custInvSearch", filterSelectId: "custInvStatus", filterColIndex: 5, paginationId: "custInvPager" });

        // Payments
        const payments = res.payments || [];
        document.getElementById("custPaymentsBody").innerHTML = payments.length ? payments.map((p) => `
            <tr>
                <td><code>${LavishUI.escapeHtml(p.transaction_reference || p.payment_id)}</code></td>
                <td>${LavishUI.escapeHtml(p.invoices?.invoice_number || "—")}</td>
                <td><strong>${fmtInr(p.amount)}</strong></td>
                <td>${LavishUI.escapeHtml(p.payment_method || "Online")}</td>
                <td><span class="status-pill ${p.payment_status}">${LavishUI.escapeHtml(p.payment_status)}</span></td>
                <td>${LavishUI.formatDate(p.verified_at || p.created_at)}</td>
                <td><button type="button" class="btn-lavish btn-outline btn-sm" onclick="CustApp.printReceipt('${p.payment_id}')">Receipt</button></td>
            </tr>`).join("") : `<tr><td colspan="7" class="empty-state">No payment history recorded.</td></tr>`;
        LavishUI.enhanceTable({ tableId: "custPaymentsTable", searchInputId: "custPaySearch", paginationId: "custPayPager" });

        // Documents
        const docs = res.documents || [];
        document.getElementById("custDocsBody").innerHTML = docs.length ? docs.map((d) => `
            <tr><td><strong>${LavishUI.escapeHtml(d.document_name)}</strong></td><td>${LavishUI.escapeHtml(d.document_type || "Document")}</td><td>${LavishUI.formatDate(d.uploaded_at || d.created_at)}</td><td><a href="${LavishUI.escapeHtml(d.document_url)}" target="_blank" rel="noopener" class="btn-lavish btn-outline btn-sm">Open</a></td></tr>`).join("")
            : `<tr><td colspan="4" class="empty-state">No documents uploaded yet.</td></tr>`;

        // Announcements
        const anns = res.announcements || [];
        document.getElementById("custAnnouncementsList").innerHTML = anns.length ? anns.map((a) => `
            <div style="padding:12px 14px;border-bottom:1px solid var(--d-border);">
                <div style="display:flex;justify-content:space-between;"><strong>${LavishUI.escapeHtml(a.title)}</strong><span class="status-pill">${LavishUI.escapeHtml(a.priority || "Normal")}</span></div>
                <p style="font-size:0.86rem;margin:6px 0 0;">${LavishUI.escapeHtml(a.body)}</p>
                <small style="color:var(--d-muted);">${LavishUI.formatDate(a.published_at || a.created_at)}</small>
            </div>`).join("") : `<div class="empty-state">No active service announcements.</div>`;

        // Profile form
        document.getElementById("cpName").value = user.full_name || "";
        document.getElementById("cpPhone").value = user.phone || "";
        document.getElementById("cpCompany").value = cust.company_name || "";
        document.getElementById("cpBuilding").value = cust.building_name || "";
        document.getElementById("cpGst").value = cust.gst_number || "";
        document.getElementById("cpType").value = cust.customer_type || "Residential";
        document.getElementById("cpAddress").value = cust.installation_address || "";
        document.getElementById("cpCity").value = cust.city || "";
        document.getElementById("cpStatePin").value = [cust.state, cust.pincode].filter(Boolean).join(" - ");

        await loadSupportChat();
        await loadNotificationPreferences();
    }

    async function loadSupportChat() {
        try {
            const res = await LavishAPI.get("/api/customer/support-messages");
            const msgs = res.messages || [];
            const box = document.getElementById("chatMessagesBox");
            if (!box) return;
            box.innerHTML = msgs.length ? msgs.map((m) => `
                <div style="margin-bottom:10px;padding:10px 12px;border-radius:10px;background:${m.sender_role === "Customer" ? "rgba(37,99,235,0.08)" : "var(--d-surface)"};border:1px solid var(--d-border);">
                    <div style="display:flex;justify-content:space-between;font-size:0.78rem;color:var(--d-muted);">
                        <strong>${LavishUI.escapeHtml(m.users?.full_name || m.sender_role)} (${LavishUI.escapeHtml(m.sender_role)})</strong>
                        <span>${LavishUI.formatDate(m.created_at)}</span>
                    </div>
                    <div style="margin-top:4px;font-size:0.88rem;">${LavishUI.escapeHtml(m.message)}</div>
                </div>`).join("") : `<div class="empty-state">Start a conversation with LAVISH support engineering.</div>`;
            box.scrollTop = box.scrollHeight;
        } catch {
            // ignore silently
        }
    }

    async function loadNotificationPreferences() {
        try {
            const res = await LavishAPI.get("/api/customer/notification-preferences");
            const p = res.preferences || {};
            const setChk = (id, val) => { const el = document.getElementById(id); if (el) el.checked = val !== false; };
            setChk("prefEmailEnabled", p.email_enabled);
            setChk("prefRealtimeEnabled", p.realtime_enabled);
            setChk("prefAmcReminders", p.amc_reminders);
            setChk("prefInvoiceAlerts", p.invoice_alerts);
        } catch {
            // ignore
        }
    }

    function bindEvents() {
        document.querySelectorAll("#custMenu button[data-section]").forEach((btn) => {
            btn.addEventListener("click", () => switchSection(btn.getAttribute("data-section")));
        });
        document.getElementById("custLogoutBtn")?.addEventListener("click", () => LavishAuth.logout());
        document.getElementById("custNotifBtn")?.addEventListener("click", () => switchSection("notifications"));
        document.getElementById("cmpCategory")?.addEventListener("change", syncEmergencyAdvisory);
        document.getElementById("cmpPriority")?.addEventListener("change", syncEmergencyAdvisory);

        document.getElementById("custServiceForm")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            try {
                await LavishAPI.post("/api/customer/services", {
                    lift_id: document.getElementById("svcLiftSelect").value || null,
                    service_type: document.getElementById("svcTypeSelect").value,
                    scheduled_date: document.getElementById("svcDate").value,
                    service_notes: document.getElementById("svcNotes").value
                });
                LavishUI.toast("Service visit scheduled.", "success");
                e.target.reset();
                await loadDashboard();
            } catch (err) { LavishUI.toast(err.message, "error"); }
        });

        document.getElementById("custComplaintForm")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const cat = document.getElementById("cmpCategory").value;
            const prio = document.getElementById("cmpPriority").value;
            const needAck = prio === "Emergency" || cat === "Emergency Rescue Required" || cat === "Elevator Stopped Between Floors";
            const ack = document.getElementById("cmpEmergencyAck")?.checked;
            if (needAck && !ack) {
                LavishUI.toast("Please acknowledge the Emergency Rescue Safety Advisory before submitting.", "error");
                return;
            }
            try {
                await LavishAPI.post("/api/customer/complaints", {
                    lift_id: document.getElementById("cmpLiftSelect").value || null,
                    category: cat,
                    priority: prio,
                    complaint_title: document.getElementById("cmpTitle").value.trim(),
                    description: document.getElementById("cmpDesc").value.trim(),
                    emergency_advisory_ack: Boolean(ack)
                });
                LavishUI.toast("Support ticket registered successfully.", "success");
                e.target.reset();
                syncEmergencyAdvisory();
                await loadDashboard();
            } catch (err) { LavishUI.toast(err.message, "error"); }
        });

        document.getElementById("btnRequestAmcRenewal")?.addEventListener("click", async () => {
            try {
                await LavishAPI.post("/api/customer/services", {
                    service_type: "AMC Renewal Enquiry",
                    scheduled_date: new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10),
                    service_notes: "Customer requested AMC contract renewal quotation."
                });
                LavishUI.toast("AMC renewal request submitted to LAVISH team.", "success");
                await loadDashboard();
            } catch (err) { LavishUI.toast(err.message, "error"); }
        });

        document.getElementById("custFeedbackForm")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            try {
                const target = document.getElementById("fbTargetSelect").value;
                const payload = {
                    rating: Number(document.getElementById("fbRating").value),
                    comments: document.getElementById("fbComments").value.trim()
                };
                if (target.startsWith("svc:")) payload.service_id = target.slice(4);
                if (target.startsWith("cmp:")) payload.complaint_id = target.slice(4);
                await LavishAPI.post("/api/customer/feedback", payload);
                LavishUI.toast("Thank you for your feedback.", "success");
                e.target.reset();
                await loadDashboard();
            } catch (err) { LavishUI.toast(err.message, "error"); }
        });

        document.getElementById("custUploadForm")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const file = document.getElementById("docFileInput").files[0];
            if (!file) return;
            try {
                const docType = document.getElementById("docTypeInput").value.trim();
                const liftId = document.getElementById("docLiftSelect").value || null;
                try {
                    const signed = await LavishAPI.post("/api/customer/upload/sign", {
                        bucket: "customer-documents",
                        fileName: file.name,
                        mimeType: file.type,
                        fileSize: file.size
                    });
                    const putRes = await fetch(signed.signedUrl, { method: "PUT", headers: { "Content-Type": file.type || "application/octet-stream" }, body: file });
                    if (!putRes.ok) throw new Error("Direct storage upload rejected.");
                    await LavishAPI.post("/api/customer/upload/complete", {
                        bucket: "customer-documents",
                        path: signed.path,
                        fileName: file.name,
                        document_type: docType,
                        lift_id: liftId
                    });
                } catch {
                    const fd = new FormData();
                    fd.append("file", file);
                    fd.append("document_type", docType);
                    if (liftId) fd.append("lift_id", liftId);
                    await LavishAPI.upload("/api/customer/upload", fd);
                }
                LavishUI.toast("Document uploaded securely.", "success");
                e.target.reset();
                await loadDashboard();
            } catch (err) { LavishUI.toast(err.message, "error"); }
        });

        document.getElementById("chatForm")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            try {
                await LavishAPI.post("/api/customer/support-messages", { message: document.getElementById("chatInput").value.trim() });
                document.getElementById("chatInput").value = "";
                await loadSupportChat();
            } catch (err) { LavishUI.toast(err.message, "error"); }
        });

        document.getElementById("saveNotifPrefsBtn")?.addEventListener("click", async () => {
            try {
                await LavishAPI.put("/api/customer/notification-preferences", {
                    email_enabled: document.getElementById("prefEmailEnabled").checked,
                    realtime_enabled: document.getElementById("prefRealtimeEnabled").checked,
                    amc_reminders: document.getElementById("prefAmcReminders").checked,
                    invoice_alerts: document.getElementById("prefInvoiceAlerts").checked
                });
                LavishUI.toast("Notification preferences updated.", "success");
            } catch (err) { LavishUI.toast(err.message, "error"); }
        });

        document.getElementById("custMarkAllRead")?.addEventListener("click", async () => {
            await LavishNotifications.markAllRead();
            document.getElementById("custNotifBadge").textContent = "0";
            LavishUI.toast("All notifications marked as read.", "success");
        });

        document.getElementById("custProfileForm")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const parts = (document.getElementById("cpStatePin").value || "").split("-").map((s) => s.trim());
            try {
                await LavishAPI.put("/api/customer/profile", {
                    full_name: document.getElementById("cpName").value.trim(),
                    phone: document.getElementById("cpPhone").value.trim(),
                    company_name: document.getElementById("cpCompany").value.trim(),
                    building_name: document.getElementById("cpBuilding").value.trim(),
                    gst_number: document.getElementById("cpGst").value.trim(),
                    customer_type: document.getElementById("cpType").value,
                    installation_address: document.getElementById("cpAddress").value.trim(),
                    city: document.getElementById("cpCity").value.trim(),
                    state: parts[0] || null,
                    pincode: parts[1] || null
                });
                LavishUI.toast("Profile updated successfully.", "success");
                await loadDashboard();
            } catch (err) { LavishUI.toast(err.message, "error"); }
        });
    }

    global.CustApp = {
        switchSection,
        openEmergencyMode,
        async quoteCustom(customizationId) {
            try {
                await LavishAPI.post("/api/customer/quotations", { customization_id: customizationId, notes: "Quote requested from saved 3D customization." });
                LavishUI.toast("Official quotation request submitted.", "success");
                await loadDashboard();
            } catch (err) { LavishUI.toast(err.message, "error"); }
        },
        async deleteCustom(customizationId) {
            if (!confirm("Delete this saved 3D configuration?")) return;
            try {
                await LavishAPI.del(`/api/customer/customizations/${customizationId}`);
                LavishUI.toast("Configuration removed.", "success");
                await loadDashboard();
            } catch (err) { LavishUI.toast(err.message, "error"); }
        },
        async confirmComplaintResolution(complaintId) {
            try {
                await LavishAPI.post(`/api/customer/complaints/${complaintId}/confirm`, {});
                LavishUI.toast("Complaint confirmed & closed.", "success");
                await loadDashboard();
            } catch (err) { LavishUI.toast(err.message, "error"); }
        },
        async payInvoice(invoiceId) {
            try {
                const ord = await LavishAPI.post("/api/payments/create-order", { invoice_id: invoiceId });
                if (!ord.gateway_configured || !global.Razorpay) {
                    LavishUI.toast("Online payment gateway requires live Razorpay API keys; invoice remains queued.", "info");
                    return;
                }
                const rzp = new global.Razorpay({
                    key: ord.key_id,
                    amount: ord.order.amount,
                    currency: ord.order.currency,
                    name: "LAVISH Elevator Systems",
                    description: ord.invoice.description || ord.invoice.invoice_number,
                    order_id: ord.order.id,
                    handler: async (resp) => {
                        await LavishAPI.post("/api/payments/verify", {
                            invoice_id: invoiceId,
                            razorpay_order_id: resp.razorpay_order_id,
                            razorpay_payment_id: resp.razorpay_payment_id,
                            razorpay_signature: resp.razorpay_signature
                        });
                        LavishUI.toast("Payment verified & receipt generated.", "success");
                        await loadDashboard();
                    }
                });
                rzp.open();
            } catch (err) { LavishUI.toast(err.message, "error"); }
        },
        printInvoicePdf(invoiceId) {
            const inv = (dashData?.invoices || []).find((i) => i.invoice_id === invoiceId);
            if (!inv || !global.LavishERP) return;
            const items = inv.items || [{ item: inv.description || inv.invoice_type, qty: 1, rate: inv.amount || inv.total_amount }];
            LavishERP.exportBrandedReportPDF({
                title: `Tax Invoice ${inv.invoice_number}`,
                dateRangeText: `Issued: ${LavishUI.formatDate(inv.created_at)} | Due: ${inv.due_date ? LavishUI.formatDate(inv.due_date) : "On Receipt"}`,
                filterText: `Customer: ${dashData?.user?.full_name || ""} (${dashData?.customer?.customer_code || ""})`,
                headers: ["Line Item / Description", "Type", "Subtotal", "Tax / GST", "Total (INR)", "Status"],
                rows: items.map((it) => [it.item || it.description || inv.invoice_type, inv.invoice_type, fmtInr(inv.amount || inv.total_amount), fmtInr(inv.tax_amount || 0), fmtInr(inv.total_amount), inv.payment_status]),
                totalsText: `Grand Total Payable: ${fmtInr(inv.total_amount)} (${inv.payment_status})`
            });
        },
        printReceipt(paymentId) {
            const p = (dashData?.payments || []).find((x) => x.payment_id === paymentId);
            if (!p || !global.LavishERP) return;
            LavishERP.exportBrandedReportPDF({
                title: `Official Payment Receipt — ${p.transaction_reference || p.payment_id}`,
                dateRangeText: `Paid On: ${LavishUI.formatDate(p.verified_at || p.created_at)}`,
                filterText: `Customer: ${dashData?.user?.full_name || ""}`,
                headers: ["Transaction Ref", "Invoice #", "Method", "Status", "Amount Paid"],
                rows: [[p.transaction_reference || p.payment_id, p.invoices?.invoice_number || "—", p.payment_method || "Online", p.payment_status, fmtInr(p.amount)]],
                totalsText: `Confirmed Payment Received: ${fmtInr(p.amount)}`
            });
        }
    };

    document.addEventListener("DOMContentLoaded", async () => {
        const session = await LavishAuth.requireAuth(["Customer"]);
        if (!session) return;

        bindEvents();
        if (global.LavishERP) LavishERP.initGlobalSearch(switchSection);
        const hash = window.location.hash.replace("#", "");
        if (hash) switchSection(hash);

        await LavishNotifications.init(session.user, (list) => {
            const unread = list.filter((n) => !n.is_read).length;
            const badge = document.getElementById("custNotifBadge");
            if (badge) badge.textContent = unread;
            const wrap = document.getElementById("custNotifList");
            if (wrap) {
                wrap.innerHTML = list.length ? list.map((n) => `
                    <div style="padding:10px 12px;border-bottom:1px solid var(--d-border);background:${n.is_read ? "transparent" : "rgba(37,99,235,0.06)"};">
                        <strong>${LavishUI.escapeHtml(n.title)}</strong>
                        <p style="font-size:0.86rem;margin:3px 0 0;">${LavishUI.escapeHtml(n.message)}</p>
                        <small style="color:var(--d-muted);">${LavishUI.formatDate(n.created_at)}</small>
                    </div>`).join("") : `<div class="empty-state">No notifications yet.</div>`;
            }
        });

        await loadDashboard();

        const custId = session.customer && session.customer.customer_id;
        LavishRealtime.subscribeTables(
            `cust-live-${session.user.user_id}`,
            [
                { table: "complaints", filter: custId ? `customer_id=eq.${custId}` : undefined },
                { table: "services", filter: custId ? `customer_id=eq.${custId}` : undefined },
                { table: "quotation_requests", filter: custId ? `customer_id=eq.${custId}` : undefined },
                { table: "installations", filter: custId ? `customer_id=eq.${custId}` : undefined },
                { table: "amc_contracts", filter: custId ? `customer_id=eq.${custId}` : undefined },
                { table: "invoices", filter: custId ? `customer_id=eq.${custId}` : undefined },
                { table: "support_messages", filter: custId ? `customer_id=eq.${custId}` : undefined }
            ],
            () => loadDashboard()
        );
    });
})(window);
