/**
 * LAVISH Customer Portal Dashboard Controller (user.js)
 */
(function (global) {
    let portalData = null;

    function switchSection(name) {
        document.querySelectorAll("#custMenu button[data-section]").forEach(b => {
            b.classList.toggle("active", b.getAttribute("data-section") === name);
        });
        document.querySelectorAll(".dash-section").forEach(sec => {
            sec.classList.toggle("active", sec.id === `sec-${name}`);
        });
        document.getElementById("custSidebar").classList.remove("open");
    }

    async function loadDashboard() {
        const res = await LavishAPI.get("/api/customer/dashboard");
        portalData = res;
        const user = res.user || {};
        const cust = res.customer || {};

        document.getElementById("custName").textContent = user.full_name || "Customer";
        document.getElementById("custCode").textContent = cust.customer_code || "CUST";
        document.getElementById("custAvatar").textContent = (user.full_name || "C")[0].toUpperCase();
        document.getElementById("custWelcomeSub").textContent = cust.building_name ? `${cust.building_name} — ${cust.customer_type}` : "LAVISH Customer Portal";

        const amcPill = document.getElementById("custAmcPill");
        amcPill.textContent = `AMC: ${cust.amc_status || "None"}`;
        amcPill.className = `status-pill ${cust.amc_status || ""}`;

        // KPIs
        document.getElementById("kpiCustLifts").textContent = (res.lifts || []).length;
        document.getElementById("kpiCustComplaints").textContent = (res.complaints || []).filter(c => !["Resolved", "Closed"].includes(c.complaint_status)).length;
        document.getElementById("kpiCustServices").textContent = (res.services || []).length;
        document.getElementById("kpiCustInvoices").textContent = (res.invoices || []).filter(i => i.payment_status !== "Paid").length;

        // Populate lift selects
        const liftOpts = `<option value="">Select Lift</option>` + (res.lifts || []).map(l =>
            `<option value="${l.lift_id}">${LavishUI.escapeHtml(l.lift_name)} (${LavishUI.escapeHtml(l.lift_model)})</option>`
        ).join("");
        document.getElementById("csLiftId").innerHTML = liftOpts;
        document.getElementById("cmpLiftId").innerHTML = liftOpts;

        // Overview lifts
        document.getElementById("custOverviewLifts").innerHTML = (res.lifts || []).length
            ? res.lifts.map(l => `
                <tr>
                    <td>${LavishUI.escapeHtml(l.lift_name)}</td>
                    <td>${LavishUI.escapeHtml(l.lift_model)}</td>
                    <td>${l.floors}</td>
                    <td>${LavishUI.escapeHtml(l.employees && l.employees.users ? l.employees.users.full_name : "Unassigned")}</td>
                    <td><span class="status-pill ${l.lift_status}">${LavishUI.escapeHtml(l.lift_status)}</span></td>
                </tr>`).join("")
            : `<tr><td colspan="5" class="empty-state">No lifts linked to your account yet.</td></tr>`;

        // Detailed lifts
        document.getElementById("custLiftsBody").innerHTML = (res.lifts || []).length
            ? res.lifts.map(l => `
                <tr>
                    <td>${LavishUI.escapeHtml(l.lift_name)}</td>
                    <td>${LavishUI.escapeHtml(l.lift_model)} (${LavishUI.escapeHtml(l.lift_type)})</td>
                    <td>${LavishUI.escapeHtml(l.capacity)} / ${LavishUI.escapeHtml(l.speed)}</td>
                    <td>${l.floors}</td>
                    <td>${LavishUI.formatDate(l.installation_date)}</td>
                    <td>${LavishUI.formatDate(l.warranty_expiry)}</td>
                    <td><span class="status-pill ${l.lift_status}">${LavishUI.escapeHtml(l.lift_status)}</span></td>
                </tr>`).join("")
            : `<tr><td colspan="7" class="empty-state">No lifts installed yet.</td></tr>`;

        // Services
        document.getElementById("custServicesBody").innerHTML = (res.services || []).length
            ? res.services.map(s => `
                <tr>
                    <td>${LavishUI.escapeHtml(s.service_number || "—")}</td>
                    <td>${LavishUI.escapeHtml(s.service_type)}</td>
                    <td>${LavishUI.escapeHtml(s.lifts ? s.lifts.lift_name : "—")}</td>
                    <td>${LavishUI.escapeHtml(s.employees && s.employees.users ? s.employees.users.full_name : "Pending")}</td>
                    <td>${LavishUI.formatDate(s.scheduled_date)}</td>
                    <td><span class="status-pill ${s.service_status}">${LavishUI.escapeHtml(s.service_status)}</span></td>
                    <td>${s.report_url ? `<a href="${LavishUI.escapeHtml(s.report_url)}" target="_blank" style="color:var(--accent);">View</a>` : "—"}</td>
                </tr>`).join("")
            : `<tr><td colspan="7" class="empty-state">No service history yet.</td></tr>`;
        LavishUI.enhanceTable({ tableId: "custServicesTable", searchInputId: "custSrvSearch", filterSelectId: "custSrvStatus", filterColIndex: 5, paginationId: "custSrvPager" });

        // Complaints
        document.getElementById("custComplaintsBody").innerHTML = (res.complaints || []).length
            ? res.complaints.map(c => `
                <tr>
                    <td>${LavishUI.escapeHtml(c.complaint_number || "—")}</td>
                    <td>${LavishUI.escapeHtml(c.complaint_title)}</td>
                    <td>${LavishUI.escapeHtml(c.lifts ? c.lifts.lift_name : "—")}</td>
                    <td><span class="status-pill ${c.priority}">${LavishUI.escapeHtml(c.priority)}</span></td>
                    <td>${LavishUI.escapeHtml(c.employees && c.employees.users ? c.employees.users.full_name : "Pending")}</td>
                    <td><span class="status-pill ${c.complaint_status}">${LavishUI.escapeHtml(c.complaint_status)}</span></td>
                    <td>${LavishUI.formatDate(c.created_at)}</td>
                </tr>`).join("")
            : `<tr><td colspan="7" class="empty-state">No complaints raised.</td></tr>`;
        LavishUI.enhanceTable({ tableId: "custComplaintsTable", searchInputId: "custCmpSearch", filterSelectId: "custCmpStatus", filterColIndex: 5, paginationId: "custCmpPager" });

        // Customizations
        document.getElementById("custCustomBody").innerHTML = (res.customizations || []).length
            ? res.customizations.map(cu => {
                const cfg = cu.configuration || {};
                return `<tr>
                    <td>${LavishUI.escapeHtml(cu.lift_models ? cu.lift_models.model_name : (cfg.model_name || "Custom"))}</td>
                    <td>${LavishUI.escapeHtml(cfg.wall || cfg.exterior || "—")} / ${LavishUI.escapeHtml(cfg.interior || cfg.flooring || "—")}</td>
                    <td>${LavishUI.escapeHtml(cfg.lighting || "—")} / ${LavishUI.escapeHtml(cfg.flooring || "—")}</td>
                    <td>${LavishUI.escapeHtml(cfg.capacity || "—")} (${LavishUI.escapeHtml(cfg.doorType || "—")})</td>
                    <td>${cu.estimated_price ? LavishUI.formatCurrency(cu.estimated_price) : "Contact for Quotation"}</td>
                    <td style="display:flex;gap:6px;">
                        <a href="../brochure.html?customizationId=${encodeURIComponent(cu.customization_id)}" class="btn-lavish btn-outline btn-sm">Edit 3D</a>
                        <button class="btn-lavish btn-lime btn-sm" onclick="CustApp.quoteCustom('${cu.model_id}', '${cu.customization_id}')">Quote</button>
                    </td>
                </tr>`;
            }).join("")
            : `<tr><td colspan="6" class="empty-state">No saved customizations yet. Visit the 3D Studio to design yours.</td></tr>`;

        // Quotations
        document.getElementById("custQuotesBody").innerHTML = (res.quotations || []).length
            ? res.quotations.map(q => `
                <tr>
                    <td>${LavishUI.escapeHtml(q.quotation_number || "—")}</td>
                    <td>${LavishUI.escapeHtml(q.lift_models ? q.lift_models.model_name : "Custom")}</td>
                    <td>${q.quoted_amount ? LavishUI.formatCurrency(q.quoted_amount) : "Awaiting Review"}</td>
                    <td><span class="status-pill ${q.quotation_status}">${LavishUI.escapeHtml(q.quotation_status)}</span></td>
                    <td>${LavishUI.escapeHtml(q.admin_notes || "—")}</td>
                    <td>${LavishUI.formatDate(q.created_at)}</td>
                </tr>`).join("")
            : `<tr><td colspan="6" class="empty-state">No quotation requests yet.</td></tr>`;

        // AMC
        document.getElementById("amcPlanVal").textContent = cust.amc_plan || "None";
        document.getElementById("amcStatusVal").textContent = cust.amc_status || "None";
        document.getElementById("amcExpiryVal").textContent = LavishUI.formatDate(cust.amc_expiry);

        // Invoices & Payments
        document.getElementById("custInvoicesBody").innerHTML = (res.invoices || []).length
            ? res.invoices.map(i => `
                <tr>
                    <td>${LavishUI.escapeHtml(i.invoice_number)}</td>
                    <td>${LavishUI.escapeHtml(i.invoice_type)}</td>
                    <td>${LavishUI.escapeHtml(i.description || "—")}</td>
                    <td>${LavishUI.formatCurrency(i.total_amount)}</td>
                    <td>${LavishUI.formatDate(i.due_date)}</td>
                    <td><span class="status-pill ${i.payment_status}">${LavishUI.escapeHtml(i.payment_status)}</span></td>
                    <td>${i.payment_status !== "Paid"
                        ? `<button class="btn-lavish btn-lime btn-sm" onclick="CustApp.payInvoice('${i.invoice_id}')">Pay Now</button>`
                        : `<span style="color:var(--accent);">Settled</span>`}</td>
                </tr>`).join("")
            : `<tr><td colspan="7" class="empty-state">No invoices available.</td></tr>`;
        LavishUI.enhanceTable({ tableId: "custInvoicesTable", searchInputId: "custInvSearch", filterSelectId: "custInvStatus", filterColIndex: 5, paginationId: "custInvPager" });

        document.getElementById("custPaymentsBody").innerHTML = (res.payments || []).length
            ? res.payments.map(p => `
                <tr>
                    <td>${LavishUI.escapeHtml(p.transaction_reference || p.payment_id.slice(0, 8))}</td>
                    <td>${LavishUI.escapeHtml(p.invoices ? p.invoices.invoice_number : "—")}</td>
                    <td>${LavishUI.formatCurrency(p.amount)}</td>
                    <td>${LavishUI.escapeHtml(p.payment_method)}</td>
                    <td><span class="status-pill ${p.payment_status}">${LavishUI.escapeHtml(p.payment_status)}</span></td>
                    <td>${LavishUI.formatDate(p.verified_at || p.created_at)}</td>
                    <td>${p.payment_status === "Verified" ? `<button class="btn-lavish btn-outline btn-sm" onclick="CustApp.printReceipt('${p.payment_id}')">Receipt</button>` : "—"}</td>
                </tr>`).join("")
            : `<tr><td colspan="7" class="empty-state">No payment history yet.</td></tr>`;
        LavishUI.enhanceTable({ tableId: "custPaymentsTable", searchInputId: "custPaySearch", paginationId: "custPayPager" });

        // Documents
        document.getElementById("custDocsBody").innerHTML = (res.documents || []).length
            ? res.documents.map(d => `
                <tr>
                    <td>${LavishUI.escapeHtml(d.document_name)}</td>
                    <td>${LavishUI.escapeHtml(d.document_type)}</td>
                    <td>${LavishUI.formatDate(d.uploaded_at)}</td>
                    <td><a href="${LavishUI.escapeHtml(d.document_url)}" target="_blank" style="color:var(--accent);">Open</a></td>
                </tr>`).join("")
            : `<tr><td colspan="4" class="empty-state">No documents uploaded.</td></tr>`;

        // Profile form
        document.getElementById("cpName").value = user.full_name || "";
        document.getElementById("cpPhone").value = user.phone || "";
        document.getElementById("cpCompany").value = cust.company_name || "";
        document.getElementById("cpBuilding").value = cust.building_name || "";
        document.getElementById("cpGst").value = cust.gst_number || "";
        document.getElementById("cpType").value = cust.customer_type || "Residential";
        document.getElementById("cpAddress").value = cust.installation_address || cust.address || "";
        document.getElementById("cpCity").value = cust.city || "";
        document.getElementById("cpStatePin").value = [cust.state, cust.pincode].filter(Boolean).join(" - ");

        await loadSupportChat();
    }

    async function loadSupportChat() {
        try {
            const res = await LavishAPI.get("/api/customer/support-messages");
            const box = document.getElementById("chatMessagesBox");
            const msgs = res.messages || [];
            box.innerHTML = msgs.length ? msgs.map(m => `
                <div style="margin-bottom:10px;padding:10px 14px;border-radius:12px;border:1px solid var(--metal-border);background:${m.sender_role === "Customer" ? "#EFF6FF" : "#FFFFFF"};">
                    <small style="color:var(--accent);font-weight:600;">${LavishUI.escapeHtml(m.users ? m.users.full_name : m.sender_role)} (${LavishUI.escapeHtml(m.sender_role)})</small>
                    <p style="margin-top:4px;font-size:0.9rem;">${LavishUI.escapeHtml(m.message)}</p>
                </div>`).join("") : '<div class="empty-state">Start a conversation with LAVISH Support.</div>';
            box.scrollTop = box.scrollHeight;
        } catch {}
    }

    // Bindings
    document.querySelectorAll("#custMenu button[data-section]").forEach(b => {
        b.addEventListener("click", () => switchSection(b.getAttribute("data-section")));
    });
    document.getElementById("custNotifBtn").addEventListener("click", () => switchSection("notifications"));
    document.getElementById("custLogoutBtn").addEventListener("click", () => LavishAuth.logout());

    document.getElementById("custServiceForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            await LavishAPI.post("/api/customer/services", {
                lift_id: document.getElementById("csLiftId").value || null,
                service_type: document.getElementById("csType").value,
                scheduled_date: document.getElementById("csDate").value || null,
                service_notes: document.getElementById("csNotes").value.trim()
            });
            e.target.reset();
            LavishUI.toast("Service request submitted.", "success");
            loadDashboard();
        } catch (err) { LavishUI.toast(err.message, "error"); }
    });

    document.getElementById("custComplaintForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            await LavishAPI.post("/api/customer/complaints", {
                lift_id: document.getElementById("cmpLiftId").value || null,
                priority: document.getElementById("cmpPriority").value,
                complaint_title: document.getElementById("cmpTitle").value.trim(),
                description: document.getElementById("cmpDesc").value.trim()
            });
            e.target.reset();
            LavishUI.toast("Complaint raised & support notified.", "success");
            loadDashboard();
        } catch (err) { LavishUI.toast(err.message, "error"); }
    });

    document.getElementById("btnRequestAmcRenewal").addEventListener("click", async () => {
        try {
            await LavishAPI.post("/api/customer/services", {
                service_type: "Annual Maintenance Renewal",
                service_notes: "Customer requested AMC plan renewal / upgrade."
            });
            LavishUI.toast("AMC renewal request sent to LAVISH Administration.", "success");
            loadDashboard();
        } catch (err) { LavishUI.toast(err.message, "error"); }
    });

    document.getElementById("custUploadForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const file = document.getElementById("docFileInput").files[0];
        if (!file) return;
        try {
            await LavishAPI.uploadDirectToStorage("/api/customer/upload", file, {
                bucket: "customer-documents",
                document_type: document.getElementById("docTypeInput").value.trim()
            });
            e.target.reset();
            LavishUI.toast("Document uploaded cleanly to cloud storage.", "success");
            loadDashboard();
        } catch (err) { LavishUI.toast(err.message, "error"); }
    });

    document.getElementById("chatForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const input = document.getElementById("chatInput");
        try {
            await LavishAPI.post("/api/customer/support-messages", { message: input.value.trim() });
            input.value = "";
            loadSupportChat();
        } catch (err) { LavishUI.toast(err.message, "error"); }
    });

    document.getElementById("custProfileForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const sp = document.getElementById("cpStatePin").value.split("-").map(s => s.trim());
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
                state: sp[0] || "",
                pincode: sp[1] || ""
            });
            LavishUI.toast("Profile updated.", "success");
            loadDashboard();
        } catch (err) { LavishUI.toast(err.message, "error"); }
    });

    document.getElementById("custMarkAllRead").addEventListener("click", async () => {
        await LavishNotifications.markAllRead();
        LavishUI.toast("All notifications marked read.", "success");
    });

    global.CustApp = {
        switchSection,
        quoteCustom: async (modelId, custId) => {
            try {
                await LavishAPI.post("/api/customer/quotations", {
                    model_id: modelId,
                    customization_id: custId,
                    requirements: { source: "Saved Customer Configuration" }
                });
                LavishUI.toast("Quotation request submitted.", "success");
                loadDashboard();
            } catch (err) { LavishUI.toast(err.message, "error"); }
        },
        payInvoice: async (invoiceId) => {
            try {
                const orderRes = await LavishAPI.post("/api/payments/create-order", { invoice_id: invoiceId });
                if (typeof Razorpay === "undefined") {
                    LavishUI.toast("Razorpay Checkout script failed to load.", "error");
                    return;
                }
                const rzp = new Razorpay({
                    key: orderRes.keyId,
                    amount: orderRes.order.amount,
                    currency: orderRes.order.currency,
                    name: "LAVISH Elevators",
                    description: `Invoice ${orderRes.order.receipt}`,
                    order_id: orderRes.order.id,
                    prefill: {
                        name: portalData.user.full_name,
                        email: portalData.user.email,
                        contact: portalData.user.phone || ""
                    },
                    handler: async (response) => {
                        try {
                            await LavishAPI.post("/api/payments/verify", response);
                            LavishUI.toast("Payment verified & invoice settled!", "success");
                            loadDashboard();
                        } catch (err) {
                            LavishUI.toast(err.message || "Payment verification failed.", "error");
                        }
                    }
                });
                rzp.open();
            } catch (err) {
                LavishUI.toast(err.message || "Payment gateway unavailable.", "error");
            }
        },
        printReceipt: (paymentId) => {
            const p = (portalData.payments || []).find(x => x.payment_id === paymentId);
            if (!p) return;
            LavishUI.printSectionPDF("Payment Receipt", `
                <p><strong>Customer:</strong> ${LavishUI.escapeHtml(portalData.user.full_name)}</p>
                <p><strong>Transaction Ref:</strong> ${LavishUI.escapeHtml(p.transaction_reference || p.payment_id)}</p>
                <p><strong>Invoice #:</strong> ${LavishUI.escapeHtml(p.invoices ? p.invoices.invoice_number : "—")}</p>
                <p><strong>Amount Paid:</strong> ${LavishUI.formatCurrency(p.amount)}</p>
                <p><strong>Status:</strong> ${LavishUI.escapeHtml(p.payment_status)}</p>
            `);
        }
    };

    document.addEventListener("DOMContentLoaded", async () => {
        const session = await LavishAuth.requireAuth(["Customer"]);
        if (!session) return;
        await LavishNotifications.init(session.user, (list) => {
            const unread = list.filter(n => !n.is_read).length;
            document.getElementById("custNotifBadge").textContent = unread;
            document.getElementById("custNotifList").innerHTML = list.length ? list.map(n => `
                <div style="padding:12px;border-bottom:1px solid var(--glass-border);display:flex;justify-content:space-between;">
                    <div><strong>${LavishUI.escapeHtml(n.title)}</strong><p style="font-size:0.86rem;color:var(--text-secondary);">${LavishUI.escapeHtml(n.message)}</p></div>
                    <small style="color:var(--text-secondary);">${LavishUI.formatDate(n.created_at)}</small>
                </div>`).join("") : '<div class="empty-state">No notifications.</div>';
        });
        await loadDashboard().catch(err => LavishUI.toast(err.message, "error"));
        const liveCid = (portalData && portalData.customer && portalData.customer.customer_id)
            || (session.customer && session.customer.customer_id);
        if (global.LavishRealtime && liveCid) {
            const cid = liveCid;
            global.LavishRealtime.subscribeTables(
                `lavish-cust-live-${cid}`,
                [
                    { table: "complaints", filter: `customer_id=eq.${cid}` },
                    { table: "services", filter: `customer_id=eq.${cid}` },
                    { table: "quotation_requests", filter: `customer_id=eq.${cid}` },
                    { table: "support_messages", filter: `customer_id=eq.${cid}` }
                ],
                (table) => {
                    if (table === "support_messages") {
                        if (typeof loadSupportChat === "function") loadSupportChat();
                    } else {
                        loadDashboard();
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
