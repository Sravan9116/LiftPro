/**
 * LAVISH Employee Field Engineering Dashboard, Smart Attendance (IST + GPS + Optional Selfie),
 * Attendance Calendar, Leave, Payslips, Expenses, Installations & Material Requests (employee.js)
 */
(function (global) {
    let empData = null;
    let durationTimer = null;
    let activeStream = null;
    let calendarCache = null;

    const fmtInr = (v) => (global.LavishERP ? LavishERP.formatInr(v) : LavishUI.formatCurrency(v));

    function istGreeting(name) {
        const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hour12: false }).format(new Date()));
        const prefix = hour < 12 ? "Good Morning" : (hour < 17 ? "Good Afternoon" : "Good Evening");
        return `${prefix}, ${name}`;
    }

    function stopCameraStream() {
        if (activeStream) {
            activeStream.getTracks().forEach((t) => t.stop());
            activeStream = null;
        }
    }

    function switchSection(name) {
        if (!document.getElementById(`sec-${name}`)) name = "overview";
        document.querySelectorAll("#empMenu button[data-section]").forEach((b) => {
            b.classList.toggle("active", b.getAttribute("data-section") === name);
        });
        document.querySelectorAll(".dash-section").forEach((sec) => {
            sec.classList.toggle("active", sec.id === `sec-${name}`);
        });
        if (global.LavishERP) LavishERP.setBreadcrumb(name.replace("-", " ").toUpperCase());
        document.getElementById("empSidebar").classList.remove("open");
    }

    function startLiveDurationTicker(checkInIso, checkOutIso) {
        clearInterval(durationTimer);
        const el = document.getElementById("kpiEmpDuration");
        if (!el) return;
        if (!checkInIso) { el.textContent = "00:00:00"; return; }
        const startMs = new Date(checkInIso).getTime();
        const render = () => {
            const endMs = checkOutIso ? new Date(checkOutIso).getTime() : Date.now();
            const diffSec = Math.max(0, Math.floor((endMs - startMs) / 1000));
            const h = String(Math.floor(diffSec / 3600)).padStart(2, "0");
            const m = String(Math.floor((diffSec % 3600) / 60)).padStart(2, "0");
            const s = String(diffSec % 60).padStart(2, "0");
            el.textContent = `${h}:${m}:${s}`;
        };
        render();
        if (!checkOutIso) durationTimer = setInterval(render, 1000);
    }

    async function loadDashboard() {
        const res = await LavishAPI.get("/api/employee/dashboard");
        empData = res;
        const emp = res.employee || {};
        const user = res.user || {};

        document.getElementById("empName").textContent = user.full_name || "Employee";
        document.getElementById("empCode").textContent = emp.employee_code || "LAV-EMP";
        document.getElementById("empAvatar").textContent = (user.full_name || "E")[0].toUpperCase();
        document.getElementById("empPageTitle").textContent = istGreeting(user.full_name || "Engineer");
        document.getElementById("empMetaLine").textContent = `Employee ID: ${emp.employee_code || "—"} · Designation: ${emp.designation || "Field Engineer"}`;

        document.getElementById("profEmpName").value = user.full_name || "";
        document.getElementById("profEmpPhone").value = user.phone || "";
        document.getElementById("profEmpDept").value = emp.department || "";
        document.getElementById("profEmpDesig").value = emp.designation || "";

        document.getElementById("kpiEmpLifts").textContent = (res.lifts || []).length;
        document.getElementById("kpiEmpComplaints").textContent = (res.complaints || []).length;
        const emergCount = (res.complaints || []).filter((c) => c.priority === "Emergency" && !["Resolved", "Closed"].includes(c.complaint_status)).length;
        document.getElementById("kpiEmpServices").textContent = `${(res.services || []).filter((s) => s.service_status !== "Completed").length} / ${emergCount}`;
        document.getElementById("kpiEmpRating").textContent = emp.rating || "5.0";

        const shift = res.assignedShift;
        document.getElementById("kpiEmpShift").textContent = shift ? `${shift.start_time.slice(0, 5)}–${shift.end_time.slice(0, 5)}` : "09:00–18:00";

        const totalBal = (res.leaveBalances || []).reduce((s, b) => s + Math.max(0, Number(b.allocated || 0) - Number(b.used || 0)), 0);
        document.getElementById("kpiEmpLeaveBal").textContent = totalBal;

        const att = res.todayAttendance;
        document.getElementById("kpiEmpAtt").textContent = att
            ? (att.check_out ? `Checked Out (${att.net_working_hours ?? att.working_hours ?? 0}h)` : (res.activeBreak ? "On Break" : `Checked In (${att.attendance_status})`))
            : "Not Checked In";
        const fmtIstTime = (iso) => iso ? new Date(iso).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" }) : "—";
        document.getElementById("kpiEmpTimes").textContent = att ? `${fmtIstTime(att.check_in)} / ${fmtIstTime(att.check_out)}` : "— / —";
        startLiveDurationTicker(att && att.check_in, att && att.check_out);

        document.getElementById("empOverviewSchedule").innerHTML = (res.services || []).length
            ? res.services.map((s) => `
                <tr><td>${LavishUI.escapeHtml(s.service_number || "—")}</td><td>${LavishUI.escapeHtml(s.service_type)}</td><td>${LavishUI.escapeHtml((s.customers && s.customers.building_name) || s.customers?.users?.full_name || "—")}</td><td>${LavishUI.formatDate(s.scheduled_date)}</td><td><span class="status-pill ${s.service_status}">${s.service_status}</span></td></tr>`).join("")
            : `<tr><td colspan="5" class="empty-state">No scheduled services assigned.</td></tr>`;

        const annHtml = (res.announcements || []).length ? res.announcements.map((a) => `
            <div style="padding:10px 12px;border-bottom:1px solid var(--d-border);">
                <div style="display:flex;justify-content:space-between;"><strong>${LavishUI.escapeHtml(a.title)}</strong><span class="status-pill">${a.priority}</span></div>
                <p style="font-size:0.82rem;color:var(--d-muted);margin-top:4px;">${LavishUI.escapeHtml(a.body)}</p>
            </div>
        `).join("") : `<div class="empty-state">No recent announcements.</div>`;
        if (document.getElementById("empOverviewAnnouncements")) document.getElementById("empOverviewAnnouncements").innerHTML = annHtml;
        if (document.getElementById("empAnnouncementsList")) document.getElementById("empAnnouncementsList").innerHTML = annHtml;

        document.getElementById("empLiftsBody").innerHTML = (res.lifts || []).length
            ? res.lifts.map((l) => `
                <tr><td>${LavishUI.escapeHtml(l.lift_name)}</td><td>${LavishUI.escapeHtml(l.lift_model)}</td><td>${LavishUI.escapeHtml(l.customers?.users?.full_name || "—")}</td><td>${LavishUI.escapeHtml(l.customers?.users?.phone || "—")}</td><td>${LavishUI.escapeHtml(l.location || l.customers?.installation_address || "—")}</td><td><span class="status-pill ${l.lift_status}">${l.lift_status}</span></td></tr>`).join("")
            : `<tr><td colspan="6" class="empty-state">No lifts assigned yet.</td></tr>`;
        LavishUI.enhanceTable({ tableId: "empLiftsTable", searchInputId: "empLiftSearch", filterSelectId: "empLiftStatus", filterColIndex: 5, paginationId: "empLiftPager" });

        const cmpStages = ["Assigned", "Accepted", "Technician Dispatched", "Technician Arrived", "Work In Progress", "Awaiting Materials", "Resolved"];
        document.getElementById("empComplaintsBody").innerHTML = (res.complaints || []).length
            ? res.complaints.map((c) => `
                <tr>
                    <td>${LavishUI.escapeHtml(c.complaint_number || "—")}</td>
                    <td>${LavishUI.escapeHtml(c.customers?.users?.full_name || "—")}<br><small>${LavishUI.escapeHtml(c.customers?.users?.phone || "")}</small></td>
                    <td><strong>${LavishUI.escapeHtml(c.complaint_title)}</strong><br><small>${LavishUI.escapeHtml(c.description)}</small></td>
                    <td><span class="status-pill ${c.priority}">${c.priority}</span></td>
                    <td><input type="text" class="form-control" id="ecnotes-${c.complaint_id}" value="${LavishUI.escapeHtml(c.resolution_notes || "")}" style="min-width:150px;"></td>
                    <td><select class="form-control" id="ecst-${c.complaint_id}" style="width:165px;">${cmpStages.map((s) => `<option value="${s}" ${c.complaint_status === s ? "selected" : ""}>${s}</option>`).join("")}</select></td>
                    <td><button class="btn-lavish btn-lime btn-sm" onclick="EmpApp.saveComplaint('${c.complaint_id}')">Update</button></td>
                </tr>`).join("")
            : `<tr><td colspan="7" class="empty-state">No complaints assigned.</td></tr>`;
        LavishUI.enhanceTable({ tableId: "empComplaintsTable", searchInputId: "empCmpSearch", filterSelectId: "empCmpStatus", filterColIndex: 5, paginationId: "empCmpPager" });

        const srvOpts = `<option value="">Attach to Service (Optional)</option>` + (res.services || []).map((s) => `<option value="${s.service_id}">${LavishUI.escapeHtml(s.service_number || s.service_type)}</option>`).join("");
        document.getElementById("uploadServiceId").innerHTML = srvOpts;
        if (document.getElementById("trServiceSelect")) document.getElementById("trServiceSelect").innerHTML = srvOpts;

        document.getElementById("empServicesBody").innerHTML = (res.services || []).length
            ? res.services.map((s) => `
                <tr>
                    <td>${LavishUI.escapeHtml(s.service_number || "—")}</td>
                    <td>${LavishUI.escapeHtml(s.service_type)}</td>
                    <td>${LavishUI.escapeHtml(s.customers?.users?.full_name || "—")}</td>
                    <td>${LavishUI.formatDate(s.scheduled_date)}</td>
                    <td><input type="text" class="form-control" id="esnotes-${s.service_id}" value="${LavishUI.escapeHtml(s.service_notes || "")}" style="min-width:150px;"></td>
                    <td><select class="form-control" id="esst-${s.service_id}" style="width:130px;">${["Scheduled", "In Progress", "Completed"].map((st) => `<option value="${st}" ${s.service_status === st ? "selected" : ""}>${st}</option>`).join("")}</select></td>
                    <td><button class="btn-lavish btn-lime btn-sm" onclick="EmpApp.saveService('${s.service_id}')">Update</button></td>
                </tr>`).join("")
            : `<tr><td colspan="7" class="empty-state">No assigned services.</td></tr>`;
        LavishUI.enhanceTable({ tableId: "empServicesTable", searchInputId: "empSrvSearch", filterSelectId: "empSrvStatus", filterColIndex: 5, paginationId: "empSrvPager" });

        document.getElementById("empAttendanceBody").innerHTML = (res.attendance || []).length
            ? res.attendance.map((a) => `
                <tr><td>${LavishUI.formatDate(a.attendance_date)}</td><td>${LavishUI.escapeHtml(a.check_in_location_name || "Office")}</td><td>${fmtIstTime(a.check_in)} IST</td><td>${fmtIstTime(a.check_out)} IST</td><td>${a.break_minutes || 0}m / ${a.net_working_hours ?? a.working_hours ?? "—"}h / OT ${a.overtime_hours || 0}h</td><td><span class="status-pill ${a.attendance_status}">${a.attendance_status}</span></td><td><span class="status-pill ${a.approval_status}">${a.approval_status || "Approved"}</span></td></tr>`).join("")
            : `<tr><td colspan="7" class="empty-state">No attendance records yet.</td></tr>`;

        const maintBody = document.getElementById("empMaintBody");
        if (maintBody) {
            maintBody.innerHTML = (res.maintenanceSchedules || []).length ? res.maintenanceSchedules.map((m) => `
                <tr><td>${LavishUI.formatDate(m.due_date)}</td><td>${LavishUI.escapeHtml(m.customers?.users?.full_name || "—")}</td><td>${LavishUI.escapeHtml(m.lifts?.lift_name || "—")}</td><td><span class="status-pill ${m.status}">${m.status}</span></td><td>${LavishUI.escapeHtml(m.notes || "—")}</td></tr>
            `).join("") : `<tr><td colspan="5" class="empty-state">No preventive maintenance visits scheduled.</td></tr>`;
        }

        // Installations timeline assigned to employee
        const instBox = document.getElementById("empInstallationsBox");
        if (instBox) {
            instBox.innerHTML = (res.installations || []).length ? res.installations.map((inst) => `
                <div class="panel-card" style="margin-bottom:12px;">
                    <div class="panel-head"><strong>${LavishUI.escapeHtml(inst.lifts?.lift_name || "Lift")} (${inst.progress_pct}%)</strong><span class="status-pill">Stage ${inst.current_stage}/14: ${LavishUI.escapeHtml(inst.stage_name)}</span></div>
                    <div class="form-grid-3">
                        <input type="number" min="1" max="14" class="form-control" id="emp-inst-st-${inst.installation_id}" value="${Math.min(11, inst.current_stage + 1)}" title="Target Stage (1-11; 12+ requires Inspection Certificate)">
                        <input type="text" class="form-control" id="emp-inst-note-${inst.installation_id}" placeholder="Progress report note">
                        <button type="button" class="btn-lavish btn-lime btn-sm" onclick="EmpApp.advanceInstallation('${inst.installation_id}')">Log Progress</button>
                    </div>
                </div>
            `).join("") : `<div class="empty-state">No installation projects assigned to you.</div>`;
        }

        document.getElementById("empPerfSummaryBox").innerHTML = `
            <div class="kpi-card"><span>Completed Services</span><strong>${(res.services || []).filter((s) => s.service_status === "Completed").length}</strong></div>
            <div class="kpi-card"><span>Resolved Complaints</span><strong>${(res.complaints || []).filter((c) => ["Resolved", "Closed"].includes(c.complaint_status)).length}</strong></div>
            <div class="kpi-card"><span>Service Rating</span><strong>${emp.rating || "5.0"} / 5.0</strong></div>
        `;

        await loadLeavesPayslipsExpensesMaterials();
    }

    async function loadLeavesPayslipsExpensesMaterials() {
        const [lvRes, psRes, expRes, mrRes] = await Promise.all([
            LavishAPI.get("/api/employee/leave").catch(() => ({ leaveTypes: [], balances: [], requests: [] })),
            LavishAPI.get("/api/employee/payslips").catch(() => ({ payroll: [], payslips: [] })),
            LavishAPI.get("/api/employee/expenses").catch(() => ({ expenses: [] })),
            LavishAPI.get("/api/employee/material-requests").catch(() => ({ requests: [], parts: [] }))
        ]);

        const ltSel = document.getElementById("lvTypeSelect");
        if (ltSel) ltSel.innerHTML = `<option value="">Select Leave Type *</option>` + (lvRes.leaveTypes || []).map((t) => `<option value="${t.leave_type_id}">${LavishUI.escapeHtml(t.name)} (${t.is_paid ? "Paid" : "Unpaid"})</option>`).join("");

        const balRow = document.getElementById("empLeaveBalancesRow");
        if (balRow) {
            balRow.innerHTML = (lvRes.balances || []).map((b) => `<div class="kpi-card"><span>${LavishUI.escapeHtml(b.leave_types?.code || "LV")} Remaining</span><strong>${Number(b.allocated || 0) - Number(b.used || 0)}</strong></div>`).join("");
        }

        const lvHist = document.getElementById("empLeaveHistoryBody");
        if (lvHist) {
            lvHist.innerHTML = (lvRes.requests || []).length ? lvRes.requests.map((r) => `
                <tr><td>${LavishUI.escapeHtml(r.leave_types?.name || "—")}</td><td>${LavishUI.formatDate(r.start_date)} &rarr; ${LavishUI.formatDate(r.end_date)}</td><td>${r.days_count}</td><td>${LavishUI.escapeHtml(r.reason)}</td><td><span class="status-pill ${r.status}">${r.status}</span></td><td>${LavishUI.escapeHtml(r.reviewer_remarks || "—")}</td></tr>
            `).join("") : `<tr><td colspan="6" class="empty-state">No leave applications yet.</td></tr>`;
        }

        const psBody = document.getElementById("empPayslipsBody");
        if (psBody) {
            psBody.innerHTML = (psRes.payroll || []).length ? psRes.payroll.map((p) => `
                <tr><td>${String(p.pay_month).padStart(2, "0")}/${p.pay_year}</td><td>${p.present_days}d / ${p.overtime_hours}h</td><td>${fmtInr(p.gross_pay)}</td><td>${fmtInr(Number(p.unpaid_deduction || 0) + Number(p.statutory_deductions || 0))}</td><td><strong>${fmtInr(p.net_pay)}</strong></td><td><span class="status-pill ${p.payroll_status}">${p.payroll_status}</span></td><td><button class="btn-lavish btn-outline btn-sm" onclick="EmpApp.printPayslip('${p.pay_month}','${p.pay_year}',${p.gross_pay},${p.net_pay},${p.present_days},${p.overtime_hours})">Payslip PDF</button></td></tr>
            `).join("") : `<tr><td colspan="7" class="empty-state">No approved salary slips available yet.</td></tr>`;
        }

        const expBody = document.getElementById("empExpensesBody");
        if (expBody) {
            expBody.innerHTML = (expRes.expenses || []).length ? expRes.expenses.map((x) => `
                <tr><td>${LavishUI.escapeHtml(x.expense_number || "—")}</td><td>${LavishUI.escapeHtml(x.title)}</td><td>${LavishUI.escapeHtml(x.category)}</td><td>${fmtInr(x.amount)}</td><td><span class="status-pill ${x.status}">${x.status}</span></td></tr>
            `).join("") : `<tr><td colspan="5" class="empty-state">No expense claims submitted.</td></tr>`;
        }

        const mrSel = document.getElementById("mrPartSelect");
        if (mrSel) mrSel.innerHTML = `<option value="">Select Spare Part *</option>` + (mrRes.parts || []).map((p) => `<option value="${p.part_id}">${LavishUI.escapeHtml(p.part_name)} (${p.available_quantity} ${p.unit} in stock)</option>`).join("");
        const mrBody = document.getElementById("empMrBody");
        if (mrBody) {
            mrBody.innerHTML = (mrRes.requests || []).length ? mrRes.requests.map((m) => `
                <tr><td>${LavishUI.escapeHtml(m.mr_number)}</td><td>${LavishUI.escapeHtml(m.inventory?.part_name || "—")}</td><td>${m.quantity}</td><td><span class="status-pill ${m.status}">${m.status}</span></td><td>${LavishUI.formatDate(m.created_at)}</td></tr>
            `).join("") : `<tr><td colspan="5" class="empty-state">No spare part requests yet.</td></tr>`;
        }
    }

    async function loadCalendar() {
        const m = document.getElementById("calMonthSel")?.value || (new Date().getMonth() + 1);
        const y = document.getElementById("calYearSel")?.value || new Date().getFullYear();
        const res = await LavishAPI.get(`/api/employee/attendance/calendar?month=${m}&year=${y}`);
        calendarCache = res;
        document.getElementById("kpiEmpPct").textContent = `${res.summary?.attendancePercentage ?? 100}%`;
        const sumLine = document.getElementById("empCalSummaryLine");
        if (sumLine) {
            sumLine.textContent = `Attendance: ${res.summary.attendancePercentage}% (${res.summary.creditedDays}/${res.summary.eligibleWorkingDays} working days) · Net Hours: ${res.summary.totalNetHours}h · Overtime: ${res.summary.totalOvertimeHours}h`;
        }
        const grid = document.getElementById("empAttendanceCalendarGrid");
        if (!grid) return;
        grid.innerHTML = (res.calendarDays || []).map((d) => `
            <div class="att-cal-cell" data-status="${LavishUI.escapeHtml(d.status)}" onclick="EmpApp.inspectCalDay('${d.date}')">
                <span class="att-cal-day">${d.day}</span>
                <span class="att-cal-tag">${LavishUI.escapeHtml(d.status)}</span>
                <small style="font-size:0.65rem;color:var(--d-muted);">${d.attendance && d.attendance.net_working_hours ? `${d.attendance.net_working_hours}h` : ""}</small>
            </div>
        `).join("");
    }

    function openSmartCheckInModal() {
        stopCameraStream();
        const policyText = (empData?.attendancePolicy?.policy_summary)
            || "GPS location is collected strictly with your consent during Check-In/Check-Out. Browser tracking stops immediately when you check out or close the tab.";

        let capturedCoords = null;
        let capturedBlob = null;

        document.getElementById("attModalTitle").textContent = "Smart Attendance Check-In (Asia/Kolkata Server Time)";
        document.getElementById("attModalBody").innerHTML = `
            <div class="banner-advisory">${LavishUI.escapeHtml(policyText)}</div>
            <form id="smartCheckInForm" class="form-grid-2">
                <div><label>Work Mode</label><select id="ciWorkMode" class="form-control"><option value="Office">Office / Branch</option><option value="Field">Field Duty (Site)</option><option value="WFH">Work From Home</option></select></div>
                <div><label>Notes</label><input type="text" id="ciNotes" class="form-control" placeholder="Site / Task notes (optional)"></div>
                <div style="grid-column:1/-1;border:1px solid var(--d-border);padding:12px;border-radius:10px;">
                    <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-weight:600;font-size:0.86rem;"><input type="checkbox" id="ciGpsConsent"> Capture current GPS location &amp; accuracy with my consent</label>
                    <small id="ciGpsStatus" style="display:block;color:var(--d-muted);margin-top:4px;">Location not captured yet. If GPS is denied/inaccurate, provide a brief manual reason below.</small>
                    <input type="text" id="ciManualReason" class="form-control" placeholder="Reason if working out-of-geofence or GPS unavailable" style="margin-top:8px;">
                </div>
                <div style="grid-column:1/-1;border:1px solid var(--d-border);padding:12px;border-radius:10px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
                        <strong style="font-size:0.86rem;">Optional Attendance Photograph</strong>
                        <button type="button" class="btn-lavish btn-outline btn-sm" id="btnStartSelfieCam"><i class="fa-solid fa-camera"></i> Open Camera</button>
                    </div>
                    <div id="selfieCamBox" style="display:none;margin-top:10px;">
                        <video id="selfieVideo" autoplay playsinline style="width:100%;max-height:220px;border-radius:8px;background:#000;"></video>
                        <canvas id="selfieCanvas" style="display:none;"></canvas>
                        <div style="display:flex;gap:8px;margin-top:8px;">
                            <button type="button" class="btn-lavish btn-lime btn-sm" id="btnCaptureSelfie">Capture Photo</button>
                            <button type="button" class="btn-lavish btn-silver btn-sm" id="btnRetakeSelfie">Retake</button>
                        </div>
                    </div>
                    <small id="selfieStatus" style="display:block;color:var(--d-muted);margin-top:4px;">Optional — not required if camera access is unavailable.</small>
                </div>
                <div style="grid-column:1/-1;"><button type="submit" id="btnConfirmCheckIn" class="btn-lavish btn-lime" style="width:100%;">Confirm Server Check-In</button></div>
            </form>
        `;
        LavishERP.openModal("attSmartModal");

        document.getElementById("ciGpsConsent").addEventListener("change", (e) => {
            const st = document.getElementById("ciGpsStatus");
            if (!e.target.checked) { capturedCoords = null; st.textContent = "GPS consent unchecked."; return; }
            if (!navigator.geolocation) { st.textContent = "Browser geolocation unavailable. Use manual reason field."; return; }
            st.textContent = "Requesting coordinates...";
            navigator.geolocation.getCurrentPosition(
                (pos) => {
                    capturedCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: Math.round(pos.coords.accuracy || 0) };
                    st.textContent = `GPS captured: ${capturedCoords.lat.toFixed(5)}, ${capturedCoords.lng.toFixed(5)} (±${capturedCoords.acc}m)`;
                },
                (err) => {
                    capturedCoords = null;
                    st.textContent = `GPS denied/unavailable (${err.message}). Please enter brief site reason above.`;
                },
                { enableHighAccuracy: true, timeout: 9000 }
            );
        });

        document.getElementById("btnStartSelfieCam").addEventListener("click", async () => {
            try {
                activeStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 } } });
                document.getElementById("selfieCamBox").style.display = "block";
                document.getElementById("selfieVideo").srcObject = activeStream;
            } catch (err) {
                document.getElementById("selfieStatus").textContent = `Camera unavailable (${err.message}). Proceeding without selfie.`;
            }
        });

        document.getElementById("btnCaptureSelfie").addEventListener("click", () => {
            const vid = document.getElementById("selfieVideo");
            const can = document.getElementById("selfieCanvas");
            can.width = 480;
            can.height = Math.round((vid.videoHeight / (vid.videoWidth || 1)) * 480) || 360;
            can.getContext("2d").drawImage(vid, 0, 0, can.width, can.height);
            can.toBlob((blob) => {
                capturedBlob = blob;
                document.getElementById("selfieStatus").textContent = `Photo captured (${Math.round((blob?.size || 0) / 1024)} KB compressed). Ready to upload privately.`;
                stopCameraStream();
            }, "image/jpeg", 0.72);
        });

        document.getElementById("btnRetakeSelfie").addEventListener("click", async () => {
            capturedBlob = null;
            document.getElementById("btnStartSelfieCam").click();
        });

        document.getElementById("smartCheckInForm").addEventListener("submit", async (e) => {
            e.preventDefault();
            const btn = document.getElementById("btnConfirmCheckIn");
            btn.disabled = true;
            try {
                let photoPath = null;
                let photoUrl = null;
                if (capturedBlob) {
                    const f = new File([capturedBlob], `att-${Date.now()}.jpg`, { type: "image/jpeg" });
                    const up = await LavishAPI.uploadDirectToStorage("/api/employee/upload", f, { bucket: "attendance-photos", document_type: "Attendance Selfie" });
                    photoPath = up.path || up.document?.storage_path || null;
                    photoUrl = up.url || null;
                }
                const res = await LavishAPI.post("/api/employee/attendance/checkin", {
                    work_mode: document.getElementById("ciWorkMode").value,
                    notes: document.getElementById("ciNotes").value.trim(),
                    location_consent: Boolean(capturedCoords),
                    latitude: capturedCoords ? capturedCoords.lat : null,
                    longitude: capturedCoords ? capturedCoords.lng : null,
                    accuracy: capturedCoords ? capturedCoords.acc : null,
                    out_of_geofence_reason: document.getElementById("ciManualReason").value.trim(),
                    photo_path: photoPath,
                    photo_url: photoUrl
                });
                stopCameraStream();
                LavishERP.closeModal("attSmartModal");
                LavishUI.toast(res.message, "success");
                loadDashboard();
                loadCalendar();
            } catch (err) {
                LavishUI.toast(err.message, "error");
            } finally {
                btn.disabled = false;
            }
        });
    }

    function openSmartCheckOutModal() {
        document.getElementById("attModalTitle").textContent = "Smart Attendance Check-Out & Daily Summary";
        document.getElementById("attModalBody").innerHTML = `
            <form id="smartCheckOutForm" class="form-grid-2">
                <div style="grid-column:1/-1;"><label>Daily Work Summary</label><textarea id="coSummary" class="form-control" rows="2" placeholder="Summary of today's site engineering work"></textarea></div>
                <div><label>Completed Tasks</label><input type="text" id="coDone" class="form-control" placeholder="Completed tickets / maintenance"></div>
                <div><label>Pending / Handover Tasks</label><input type="text" id="coPending" class="form-control" placeholder="Pending follow-ups"></div>
                <div style="grid-column:1/-1;"><button type="submit" id="btnConfirmCheckOut" class="btn-lavish btn-lime" style="width:100%;">Confirm Server Check-Out</button></div>
            </form>
        `;
        LavishERP.openModal("attSmartModal");
        document.getElementById("smartCheckOutForm").addEventListener("submit", async (e) => {
            e.preventDefault();
            const btn = document.getElementById("btnConfirmCheckOut");
            btn.disabled = true;
            try {
                const res = await LavishAPI.post("/api/employee/attendance/checkout", {
                    daily_summary: document.getElementById("coSummary").value.trim(),
                    completed_tasks: document.getElementById("coDone").value.trim(),
                    pending_tasks: document.getElementById("coPending").value.trim()
                });
                LavishERP.closeModal("attSmartModal");
                LavishUI.toast(res.message, "success");
                loadDashboard();
                loadCalendar();
            } catch (err) { LavishUI.toast(err.message, "error"); } finally { btn.disabled = false; }
        });
    }

    // Event bindings
    document.querySelectorAll("#empMenu button[data-section]").forEach((b) => {
        b.addEventListener("click", () => switchSection(b.getAttribute("data-section")));
    });
    document.getElementById("empNotifBtn").addEventListener("click", () => switchSection("notifications"));
    document.getElementById("empLogoutBtn").addEventListener("click", () => LavishAuth.logout());
    document.getElementById("btnCheckIn").addEventListener("click", openSmartCheckInModal);
    document.getElementById("btnCheckOut").addEventListener("click", openSmartCheckOutModal);

    document.getElementById("btnStartBreak").addEventListener("click", async () => {
        try { const res = await LavishAPI.post("/api/employee/attendance/break/start", {}); LavishUI.toast(res.message, "success"); loadDashboard(); }
        catch (err) { LavishUI.toast(err.message, "error"); }
    });
    document.getElementById("btnEndBreak").addEventListener("click", async () => {
        try { const res = await LavishAPI.post("/api/employee/attendance/break/end", {}); LavishUI.toast(res.message, "success"); loadDashboard(); }
        catch (err) { LavishUI.toast(err.message, "error"); }
    });

    document.getElementById("attCorrectionForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            await LavishAPI.post("/api/employee/attendance/corrections", {
                target_date: document.getElementById("corrDate").value,
                requested_status: document.getElementById("corrStatus").value,
                reason: document.getElementById("corrReason").value.trim()
            });
            e.target.reset();
            LavishUI.toast("Attendance correction request submitted.", "success");
        } catch (err) { LavishUI.toast(err.message, "error"); }
    });

    document.getElementById("empApplyLeaveForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            await LavishAPI.post("/api/employee/leave", {
                leave_type_id: document.getElementById("lvTypeSelect").value,
                start_date: document.getElementById("lvStart").value,
                end_date: document.getElementById("lvEnd").value,
                is_half_day: document.getElementById("lvHalfDay").checked,
                alt_contact: document.getElementById("lvAltContact").value.trim(),
                reason: document.getElementById("lvReason").value.trim()
            });
            e.target.reset();
            LavishUI.toast("Leave application submitted.", "success");
            loadLeavesPayslipsExpensesMaterials();
        } catch (err) { LavishUI.toast(err.message, "error"); }
    });

    document.getElementById("empExpenseForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            await LavishAPI.post("/api/employee/expenses", {
                title: document.getElementById("empExpTitle").value.trim(),
                category: document.getElementById("empExpCat").value,
                amount: Number(document.getElementById("empExpAmt").value)
            });
            e.target.reset();
            LavishUI.toast("Expense claim submitted.", "success");
            loadLeavesPayslipsExpensesMaterials();
        } catch (err) { LavishUI.toast(err.message, "error"); }
    });

    document.getElementById("empMaterialForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            await LavishAPI.post("/api/employee/material-requests", {
                part_id: document.getElementById("mrPartSelect").value,
                quantity: Number(document.getElementById("mrQtyInput").value),
                reason: document.getElementById("mrReasonInput").value.trim()
            });
            e.target.reset();
            LavishUI.toast("Material request submitted to warehouse.", "success");
            loadLeavesPayslipsExpensesMaterials();
        } catch (err) { LavishUI.toast(err.message, "error"); }
    });

    document.getElementById("submitTechReportForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            await LavishAPI.post("/api/employee/service-reports", {
                service_id: document.getElementById("trServiceSelect").value || null,
                findings: document.getElementById("trFindings").value.trim()
            });
            e.target.reset();
            LavishUI.toast("Technical report saved cleanly.", "success");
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
            LavishUI.toast("File uploaded to private Supabase Storage.", "success");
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

    const btnCalLoad = document.getElementById("btnLoadCalendar");
    if (btnCalLoad) btnCalLoad.addEventListener("click", loadCalendar);
    const btnPrintCal = document.getElementById("btnPrintEmpCal");
    if (btnPrintCal) {
        btnPrintCal.addEventListener("click", () => {
            if (!calendarCache) return;
            LavishERP.exportBrandedReportPDF({
                title: `Monthly Attendance Sheet (${calendarCache.month}/${calendarCache.year})`,
                dateRangeText: `${calendarCache.month}/${calendarCache.year}`,
                filterText: `Employee: ${empData?.employee?.employee_code || ""}`,
                headers: ["Date", "Status", "Check In", "Check Out", "Net Hours", "Overtime"],
                rows: (calendarCache.calendarDays || []).map((d) => [d.date, d.status, d.attendance?.check_in || "—", d.attendance?.check_out || "—", d.attendance?.net_working_hours ?? 0, d.attendance?.overtime_hours ?? 0]),
                totalsText: `Attendance %: ${calendarCache.summary?.attendancePercentage}% · Net Hrs: ${calendarCache.summary?.totalNetHours}h`
            });
        });
    }

    global.EmpApp = {
        switchSection,
        saveComplaint: async (id) => {
            await LavishAPI.patch(`/api/employee/complaints/${id}`, {
                complaint_status: document.getElementById(`ecst-${id}`).value,
                resolution_notes: document.getElementById(`ecnotes-${id}`).value
            });
            LavishUI.toast("Complaint status updated.", "success");
            loadDashboard();
        },
        saveService: async (id) => {
            await LavishAPI.patch(`/api/employee/services/${id}`, {
                service_status: document.getElementById(`esst-${id}`).value,
                service_notes: document.getElementById(`esnotes-${id}`).value
            });
            LavishUI.toast("Service record updated.", "success");
            loadDashboard();
        },
        advanceInstallation: async (id) => {
            try {
                await LavishAPI.post(`/api/employee/installations/${id}/progress`, {
                    stage_number: document.getElementById(`emp-inst-st-${id}`).value,
                    notes: document.getElementById(`emp-inst-note-${id}`).value.trim()
                });
                LavishUI.toast("Installation stage updated.", "success");
                loadDashboard();
            } catch (err) { LavishUI.toast(err.message, "error"); }
        },
        inspectCalDay: (isoDate) => {
            const d = (calendarCache?.calendarDays || []).find((x) => x.date === isoDate);
            if (!d) return;
            const a = d.attendance;
            LavishUI.toast(`${isoDate}: ${d.status}${a ? ` · Net ${a.net_working_hours ?? a.working_hours ?? 0}h · OT ${a.overtime_hours || 0}h` : ""}`, "info");
        },
        printPayslip: (m, y, gross, net, present, ot) => {
            LavishERP.exportBrandedReportPDF({
                title: `Employee Payslip (${String(m).padStart(2, "0")}/${y})`,
                dateRangeText: `Pay Period: ${String(m).padStart(2, "0")}/${y}`,
                filterText: `${empData?.user?.full_name || ""} (${empData?.employee?.employee_code || ""})`,
                headers: ["Employee", "Present Days", "Overtime Hrs", "Gross Pay", "Net Pay"],
                rows: [[empData?.user?.full_name || "Employee", present, ot, fmtInr(gross), fmtInr(net)]],
                totalsText: `Net Credited: ${fmtInr(net)}`
            });
        }
    };

    document.addEventListener("DOMContentLoaded", async () => {
        const session = await LavishAuth.requireAuth(["Employee"]);
        if (!session) return;

        // Populate month/year calendar selects
        const cm = document.getElementById("calMonthSel");
        const cy = document.getElementById("calYearSel");
        if (cm && cy) {
            const now = new Date();
            for (let m = 1; m <= 12; m++) cm.innerHTML += `<option value="${m}" ${m === now.getMonth() + 1 ? "selected" : ""}>Month ${String(m).padStart(2, "0")}</option>`;
            cy.value = now.getFullYear();
        }
        if (global.LavishERP) LavishERP.initGlobalSearch(switchSection);

        await LavishNotifications.init(session.user, (list) => {
            const unread = list.filter((n) => !n.is_read).length;
            document.getElementById("empNotifBadge").textContent = unread;
            document.getElementById("empNotifList").innerHTML = list.length ? list.map((n) => `
                <div style="padding:12px;border-bottom:1px solid var(--d-border);display:flex;justify-content:space-between;">
                    <div><strong>${LavishUI.escapeHtml(n.title)}</strong><p style="font-size:0.84rem;color:var(--d-muted);">${LavishUI.escapeHtml(n.message)}</p></div>
                    <small style="color:var(--d-muted);">${LavishUI.formatDate(n.created_at)}</small>
                </div>`).join("") : '<div class="empty-state">No notifications.</div>';
        });

        await loadDashboard().catch((err) => LavishUI.toast(err.message, "error"));
        await loadCalendar().catch(() => {});

        if (global.LavishRealtime && session.employee && session.employee.employee_id) {
            const eid = session.employee.employee_id;
            global.LavishRealtime.subscribeTables(
                `lavish-emp-live-${eid}`,
                [
                    { table: "complaints", filter: `assigned_employee=eq.${eid}` },
                    { table: "services", filter: `employee_id=eq.${eid}` },
                    { table: "attendance", filter: `employee_id=eq.${eid}` },
                    { table: "leave_requests", filter: `employee_id=eq.${eid}` },
                    { table: "material_requests", filter: `employee_id=eq.${eid}` },
                    { table: "payroll", filter: `employee_id=eq.${eid}` }
                ],
                () => loadDashboard()
            );
        }

        if (window.location.hash) {
            const target = window.location.hash.replace("#", "");
            if (document.getElementById(`sec-${target}`)) switchSection(target);
        }
    });
})(window);
