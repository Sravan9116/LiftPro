/**
 * LAVISH Employee Field Dashboard Controller (employee.js)
 */
(function (global) {
    let empData = null;

    function switchSection(name) {
        document.querySelectorAll("#empMenu button[data-section]").forEach(b => {
            b.classList.toggle("active", b.getAttribute("data-section") === name);
        });
        document.querySelectorAll(".dash-section").forEach(sec => {
            sec.classList.toggle("active", sec.id === `sec-${name}`);
        });
        document.getElementById("empSidebar").classList.remove("open");
    }

    async function loadDashboard() {
        const res = await LavishAPI.get("/api/employee/dashboard");
        empData = res;
        const emp = res.employee || {};
        const user = res.user || {};

        document.getElementById("empName").textContent = user.full_name || "Employee";
        document.getElementById("empCode").textContent = emp.employee_code || "EMP";
        document.getElementById("empAvatar").textContent = (user.full_name || "E")[0].toUpperCase();
        document.getElementById("empMetaLine").textContent = `${emp.department || ""} — ${emp.designation || ""}`;

        document.getElementById("profEmpName").value = user.full_name || "";
        document.getElementById("profEmpPhone").value = user.phone || "";
        document.getElementById("profEmpDept").value = emp.department || "";
        document.getElementById("profEmpDesig").value = emp.designation || "";

        document.getElementById("kpiEmpLifts").textContent = (res.lifts || []).length;
        document.getElementById("kpiEmpComplaints").textContent = (res.complaints || []).length;
        document.getElementById("kpiEmpServices").textContent = (res.services || []).length;

        const att = res.todayAttendance;
        document.getElementById("kpiEmpAtt").textContent = att
            ? (att.check_out ? `Checked Out (${att.working_hours || 0}h)` : "Checked In")
            : "Not Checked In";

        document.getElementById("empOverviewSchedule").innerHTML = (res.services || []).length
            ? res.services.map(s => `
                <tr>
                    <td>${LavishUI.escapeHtml(s.service_number || "—")}</td>
                    <td>${LavishUI.escapeHtml(s.service_type)}</td>
                    <td>${LavishUI.escapeHtml((s.customers && s.customers.building_name) || (s.customers && s.customers.users && s.customers.users.full_name) || s.requester_name || "—")}</td>
                    <td>${LavishUI.formatDate(s.scheduled_date)}</td>
                    <td><span class="status-pill ${s.service_status}">${LavishUI.escapeHtml(s.service_status)}</span></td>
                </tr>`).join("")
            : `<tr><td colspan="5" class="empty-state">No scheduled services assigned.</td></tr>`;

        document.getElementById("empLiftsBody").innerHTML = (res.lifts || []).length
            ? res.lifts.map(l => `
                <tr>
                    <td>${LavishUI.escapeHtml(l.lift_name)}</td>
                    <td>${LavishUI.escapeHtml(l.lift_model)}</td>
                    <td>${LavishUI.escapeHtml(l.customers && l.customers.users ? l.customers.users.full_name : "—")} (${LavishUI.escapeHtml(l.customers ? l.customers.building_name || "" : "")})</td>
                    <td>${LavishUI.escapeHtml(l.customers && l.customers.users ? l.customers.users.phone || "—" : "—")}</td>
                    <td>${LavishUI.escapeHtml(l.location || (l.customers ? l.customers.installation_address : "—") || "—")}</td>
                    <td><span class="status-pill ${l.lift_status}">${LavishUI.escapeHtml(l.lift_status)}</span></td>
                </tr>`).join("")
            : `<tr><td colspan="6" class="empty-state">No lifts assigned yet.</td></tr>`;

        document.getElementById("empComplaintsBody").innerHTML = (res.complaints || []).length
            ? res.complaints.map(c => `
                <tr>
                    <td>${LavishUI.escapeHtml(c.complaint_number || "—")}</td>
                    <td>${LavishUI.escapeHtml(c.customers && c.customers.users ? c.customers.users.full_name : "—")}</td>
                    <td>${LavishUI.escapeHtml(c.complaint_title)}</td>
                    <td><span class="status-pill ${c.priority}">${LavishUI.escapeHtml(c.priority)}</span></td>
                    <td><input type="text" class="form-control" id="ecnotes-${c.complaint_id}" value="${LavishUI.escapeHtml(c.resolution_notes || "")}" placeholder="Notes"></td>
                    <td>
                        <select class="form-control" id="ecst-${c.complaint_id}">
                            ${["Assigned", "In Progress", "Resolved", "Closed"].map(st => `<option value="${st}" ${c.complaint_status === st ? "selected" : ""}>${st}</option>`).join("")}
                        </select>
                    </td>
                    <td><button class="btn-lavish btn-lime btn-sm" onclick="EmpApp.saveComplaint('${c.complaint_id}')">Save</button></td>
                </tr>`).join("")
            : `<tr><td colspan="7" class="empty-state">No complaints assigned.</td></tr>`;
        LavishUI.enhanceTable({ tableId: "empLiftsTable", searchInputId: "empLiftSearch", filterSelectId: "empLiftStatus", filterColIndex: 5, paginationId: "empLiftPager" });
        LavishUI.enhanceTable({ tableId: "empComplaintsTable", searchInputId: "empCmpSearch", filterSelectId: "empCmpStatus", filterColIndex: 5, paginationId: "empCmpPager" });

        document.getElementById("empServicesBody").innerHTML = (res.services || []).length
            ? res.services.map(s => `
                <tr>
                    <td>${LavishUI.escapeHtml(s.service_number || "—")}</td>
                    <td>${LavishUI.escapeHtml(s.service_type)}</td>
                    <td>${LavishUI.escapeHtml((s.customers && s.customers.users && s.customers.users.full_name) || s.requester_name || "—")}</td>
                    <td>${LavishUI.formatDate(s.scheduled_date)}</td>
                    <td><input type="text" class="form-control" id="esnotes-${s.service_id}" value="${LavishUI.escapeHtml(s.service_notes || "")}" placeholder="Work notes"></td>
                    <td>
                        <select class="form-control" id="esst-${s.service_id}">
                            ${["Scheduled", "In Progress", "Completed"].map(st => `<option value="${st}" ${s.service_status === st ? "selected" : ""}>${st}</option>`).join("")}
                        </select>
                    </td>
                    <td><button class="btn-lavish btn-lime btn-sm" onclick="EmpApp.saveService('${s.service_id}')">Save</button></td>
                </tr>`).join("")
            : `<tr><td colspan="7" class="empty-state">No services assigned.</td></tr>`;
        LavishUI.enhanceTable({ tableId: "empServicesTable", searchInputId: "empSrvSearch", filterSelectId: "empSrvStatus", filterColIndex: 5, paginationId: "empSrvPager" });

        document.getElementById("uploadServiceId").innerHTML = `<option value="">Attach to Service (Optional)</option>` + (res.services || []).map(s =>
            `<option value="${s.service_id}">${LavishUI.escapeHtml(s.service_number || s.service_type)}</option>`
        ).join("");

        document.getElementById("empAttendanceBody").innerHTML = (res.attendance || []).length
            ? res.attendance.map(a => `
                <tr>
                    <td>${LavishUI.formatDate(a.attendance_date)}</td>
                    <td>${a.check_in ? new Date(a.check_in).toLocaleTimeString() : "—"}</td>
                    <td>${a.check_out ? new Date(a.check_out).toLocaleTimeString() : "—"}</td>
                    <td>${a.working_hours ?? "—"}</td>
                    <td><span class="status-pill ${a.attendance_status}">${LavishUI.escapeHtml(a.attendance_status)}</span></td>
                </tr>`).join("")
            : `<tr><td colspan="5" class="empty-state">No attendance records yet.</td></tr>`;
    }

    document.querySelectorAll("#empMenu button[data-section]").forEach(b => {
        b.addEventListener("click", () => switchSection(b.getAttribute("data-section")));
    });
    document.getElementById("empNotifBtn").addEventListener("click", () => switchSection("notifications"));
    document.getElementById("empLogoutBtn").addEventListener("click", () => LavishAuth.logout());

    document.getElementById("btnCheckIn").addEventListener("click", async () => {
        try {
            const res = await LavishAPI.post("/api/employee/attendance/checkin", {});
            LavishUI.toast(res.message, "success");
            loadDashboard();
        } catch (err) { LavishUI.toast(err.message, "error"); }
    });

    document.getElementById("btnCheckOut").addEventListener("click", async () => {
        try {
            const res = await LavishAPI.post("/api/employee/attendance/checkout", {});
            LavishUI.toast(res.message, "success");
            loadDashboard();
        } catch (err) { LavishUI.toast(err.message, "error"); }
    });

    document.getElementById("empUploadForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const file = document.getElementById("empFileInput").files[0];
        if (!file) return;
        try {
            const up = await LavishAPI.uploadDirectToStorage("/api/employee/upload", file, {
                bucket: "service-reports",
                document_type: document.getElementById("uploadType").value
            });
            const srvId = document.getElementById("uploadServiceId").value;
            const kind = document.getElementById("uploadType").value;
            if (srvId && up.url) {
                const patch = {};
                if (kind.includes("Before")) patch.before_image_url = up.url;
                else if (kind.includes("After")) patch.after_image_url = up.url;
                else if (kind.includes("Proof")) patch.proof_image_url = up.url;
                else patch.report_url = up.url;
                await LavishAPI.patch(`/api/employee/services/${srvId}`, patch);
            }
            e.target.reset();
            LavishUI.toast("File uploaded to Supabase Storage.", "success");
            loadDashboard();
        } catch (err) { LavishUI.toast(err.message, "error"); }
    });

    document.getElementById("empProfileForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            await LavishAPI.put("/api/employee/profile", {
                full_name: document.getElementById("profEmpName").value.trim(),
                phone: document.getElementById("profEmpPhone").value.trim()
            });
            LavishUI.toast("Profile updated.", "success");
            loadDashboard();
        } catch (err) { LavishUI.toast(err.message, "error"); }
    });

    global.EmpApp = {
        saveComplaint: async (id) => {
            await LavishAPI.patch(`/api/employee/complaints/${id}`, {
                complaint_status: document.getElementById(`ecst-${id}`).value,
                resolution_notes: document.getElementById(`ecnotes-${id}`).value
            });
            LavishUI.toast("Complaint updated.", "success");
            loadDashboard();
        },
        saveService: async (id) => {
            await LavishAPI.patch(`/api/employee/services/${id}`, {
                service_status: document.getElementById(`esst-${id}`).value,
                service_notes: document.getElementById(`esnotes-${id}`).value
            });
            LavishUI.toast("Service record updated.", "success");
            loadDashboard();
        }
    };

    document.addEventListener("DOMContentLoaded", async () => {
        const session = await LavishAuth.requireAuth(["Employee"]);
        if (!session) return;
        await LavishNotifications.init(session.user, (list) => {
            const unread = list.filter(n => !n.is_read).length;
            document.getElementById("empNotifBadge").textContent = unread;
            document.getElementById("empNotifList").innerHTML = list.length ? list.map(n => `
                <div style="padding:12px;border-bottom:1px solid var(--glass-border);display:flex;justify-content:space-between;">
                    <div><strong>${LavishUI.escapeHtml(n.title)}</strong><p style="font-size:0.86rem;color:var(--text-secondary);">${LavishUI.escapeHtml(n.message)}</p></div>
                    <small style="color:var(--text-secondary);">${LavishUI.formatDate(n.created_at)}</small>
                </div>`).join("") : '<div class="empty-state">No notifications.</div>';
        });
        await loadDashboard().catch(err => LavishUI.toast(err.message, "error"));
        if (window.LavishRealtime && session.employee && session.employee.employee_id) {
            const eid = session.employee.employee_id;
            window.LavishRealtime.subscribeTables(
                `lavish-emp-live-${eid}`,
                [
                    { table: "complaints", filter: `assigned_employee=eq.${eid}` },
                    { table: "services", filter: `employee_id=eq.${eid}` },
                    { table: "attendance", filter: `employee_id=eq.${eid}` }
                ],
                () => loadDashboard()
            );
        }
    });
})(window);
