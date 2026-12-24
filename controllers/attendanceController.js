const supabase = require("../config/supabase");
const { sendTemplatedEmail } = require("../config/email");
const { getPublicSiteUrl } = require("../config/publicSite");
const { getIstDateString, getIstParts, haversineDistanceMeters, isCheckInLate } = require("../utils/istTime");

async function loadCompanyContext(employeeId) {
    const [settingsRows, empRows, shiftRows, locRows] = await Promise.all([
        supabase.rest("company_settings", { query: "select=timezone,attendance_policy,location_retention_days&limit=1" }).catch(() => []),
        employeeId ? supabase.rest("employees", { query: `select=*,shifts(*),work_locations(*)&employee_id=eq.${encodeURIComponent(employeeId)}&limit=1` }).catch(() => []) : Promise.resolve([]),
        supabase.rest("shifts", { query: "select=*&is_active=eq.true&order=created_at.asc&limit=5" }).catch(() => []),
        supabase.rest("work_locations", { query: "select=*&is_active=eq.true&order=created_at.asc" }).catch(() => [])
    ]);

    const settings = (settingsRows && settingsRows[0]) || {};
    const timezone = settings.timezone || "Asia/Kolkata";
    const policy = settings.attendance_policy || {};
    const employee = (empRows && empRows[0]) || null;
    const shift = (employee && employee.shifts) || (shiftRows && shiftRows[0]) || {
        shift_id: null,
        shift_name: "Standard Day Shift",
        start_time: "09:00:00",
        end_time: "18:00:00",
        grace_minutes: 15,
        break_minutes: 60,
        min_full_day_hours: 8,
        min_half_day_hours: 4,
        overtime_eligible: true,
        is_overnight: false
    };
    const assignedLoc = (employee && employee.work_locations) || null;
    const locations = locRows || [];

    return { timezone, policy, employee, shift, assignedLoc, locations };
}

exports.getAttendance = async (req, res) => {
    try {
        let query = "select=*,employees(employee_code,department,designation,users(full_name,profile_image))&order=attendance_date.desc,check_in.desc";
        if (req.user.role === "Employee" && req.employee) {
            query += `&employee_id=eq.${encodeURIComponent(req.employee.employee_id)}`;
        } else if (!["Super Administrator", "Administrator"].includes(req.user.role)) {
            return res.status(403).json({ success: false, message: "Access denied." });
        }
        const attendance = await supabase.rest("attendance", { query });
        return res.status(200).json({ success: true, attendance: attendance || [] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.employeeCheckIn = async (req, res) => {
    try {
        if (!req.employee) {
            return res.status(404).json({ success: false, message: "Employee profile not found." });
        }
        const empId = req.employee.employee_id;
        const {
            latitude = null,
            longitude = null,
            accuracy = null,
            location_consent = false,
            work_mode = "Office",
            out_of_geofence_reason = "",
            notes = "",
            photo_path = null,
            photo_url = null
        } = req.body || {};

        const { timezone, policy, shift, assignedLoc, locations } = await loadCompanyContext(empId);
        const now = new Date();
        const businessDate = getIstDateString(now, timezone);

        // Block overlapping active session (including overnight shift opened yesterday)
        const openSessions = await supabase.rest("attendance", {
            query: `select=*&employee_id=eq.${encodeURIComponent(empId)}&check_in=not.is.null&check_out=is.null&limit=1`
        });
        if (openSessions && openSessions[0]) {
            return res.status(409).json({
                success: false,
                code: "OPEN_SESSION_EXISTS",
                message: `You already have an active check-in session from ${openSessions[0].attendance_date}. Please check out first.`,
                attendance: openSessions[0]
            });
        }

        // Prevent duplicate check-in for current business date
        const todayRows = await supabase.rest("attendance", {
            query: `select=*&employee_id=eq.${encodeURIComponent(empId)}&attendance_date=eq.${businessDate}&limit=1`
        });
        if (todayRows && todayRows[0] && todayRows[0].check_in) {
            return res.status(409).json({
                success: false,
                code: "ALREADY_CHECKED_IN",
                message: `Attendance already checked in for ${businessDate} (${timezone}).`,
                attendance: todayRows[0]
            });
        }

        // Evaluate GPS distance honestly & without auto-accusing if inaccurate or denied
        let targetLocation = assignedLoc;
        let distanceM = null;
        let withinGeofence = true;
        let locationName = work_mode === "Field" ? "Field Site" : (work_mode === "WFH" ? "Remote / WFH" : "Head Office");

        const hasCoords = location_consent === true && latitude !== null && longitude !== null
            && !Number.isNaN(Number(latitude)) && !Number.isNaN(Number(longitude));

        if (hasCoords) {
            if (!targetLocation && locations.length) {
                let bestLoc = null;
                let bestDist = Infinity;
                for (const loc of locations) {
                    const d = haversineDistanceMeters(Number(latitude), Number(longitude), Number(loc.latitude), Number(loc.longitude));
                    if (d < bestDist) {
                        bestDist = d;
                        bestLoc = loc;
                    }
                }
                targetLocation = bestLoc;
                distanceM = bestDist;
            } else if (targetLocation) {
                distanceM = haversineDistanceMeters(Number(latitude), Number(longitude), Number(targetLocation.latitude), Number(targetLocation.longitude));
            }

            if (targetLocation) {
                locationName = targetLocation.location_name;
                withinGeofence = distanceM <= Number(targetLocation.allowed_radius || 250);
            }
        }

        if (policy && policy.require_gps_for_field && work_mode === "Field" && !hasCoords && !out_of_geofence_reason) {
            return res.status(400).json({
                success: false,
                code: "GPS_OR_REASON_REQUIRED",
                message: "Please grant location consent or provide a manual reason if GPS is unavailable."
            });
        }

        if (policy && policy.require_selfie && !photo_path && !req.body.selfie_unavailable_reason) {
            return res.status(400).json({
                success: false,
                code: "SELFIE_OR_REASON_REQUIRED",
                message: "Attendance photo is enabled by company policy. Capture a photo or provide camera fallback reason."
            });
        }

        const late = isCheckInLate(now, shift.start_time, shift.grace_minutes, timezone);
        let status = "Present";
        if (work_mode === "WFH") status = "Work From Home";
        else if (work_mode === "Field") status = "Field Duty";
        else if (late) status = "Late";

        const needsApproval = Boolean((!withinGeofence) || (hasCoords && accuracy && Number(accuracy) > 1500) || (work_mode === "WFH"));
        if (!withinGeofence && policy && policy.geofence_strict && !out_of_geofence_reason) {
            return res.status(400).json({
                success: false,
                code: "OUT_OF_GEOFENCE_REASON_REQUIRED",
                distance_m: distanceM,
                allowed_radius: targetLocation ? targetLocation.allowed_radius : 250,
                message: `You appear ${distanceM}m away from ${locationName}. Please submit a brief reason for manager approval.`
            });
        }

        const payload = {
            employee_id: empId,
            attendance_date: businessDate,
            check_in: now.toISOString(),
            shift_id: shift.shift_id || null,
            work_location_id: targetLocation ? targetLocation.location_id : null,
            check_in_location_name: locationName,
            check_in_lat: hasCoords ? Number(latitude) : null,
            check_in_lng: hasCoords ? Number(longitude) : null,
            check_in_accuracy: hasCoords && accuracy !== null ? Number(accuracy) : null,
            check_in_distance_m: distanceM,
            check_in_within_geofence: withinGeofence,
            check_in_photo_path: photo_path || null,
            check_in_photo_url: photo_url || null,
            is_overnight: Boolean(shift.is_overnight),
            location_consent: Boolean(location_consent),
            out_of_geofence_reason: out_of_geofence_reason ? String(out_of_geofence_reason).trim() : null,
            attendance_status: status,
            approval_status: needsApproval ? "Pending" : "Approved",
            notes: notes ? String(notes).trim() : null
        };

        const inserted = await supabase.rest("attendance", {
            method: "POST",
            body: payload
        });
        const record = inserted && inserted[0];

        if (record && hasCoords) {
            await supabase.rest("attendance_locations", {
                method: "POST",
                body: {
                    attendance_id: record.attendance_id,
                    employee_id: empId,
                    event_type: "Check-In",
                    latitude: Number(latitude),
                    longitude: Number(longitude),
                    accuracy_m: accuracy !== null ? Number(accuracy) : null,
                    distance_m: distanceM,
                    consent_given: true
                }
            }).catch(() => {});
        }

        // Notify admins in real time (handled silently if table empty)
        const admins = await supabase.rest("users", {
            query: "select=user_id&role=in.(Super%20Administrator,Administrator)&account_status=eq.Active"
        }).catch(() => []);
        for (const a of admins || []) {
            await supabase.rest("notifications", {
                method: "POST",
                body: {
                    user_id: a.user_id,
                    title: needsApproval ? "Check-In Approval Needed" : "Employee Checked In",
                    message: `${req.user.full_name} (${req.employee.employee_code}) checked in (${status}) at ${getIstParts(now, timezone).timeStr} IST.`,
                    notification_type: "attendance_checkin",
                    metadata: { attendance_id: record && record.attendance_id, employee_id: empId }
                }
            }).catch(() => {});
        }

        return res.status(201).json({
            success: true,
            message: needsApproval
                ? "Checked in cleanly and flagged for supervisor approval."
                : "Checked in successfully.",
            timezone,
            withinGeofence,
            distanceM,
            attendance: record
        });
    } catch (err) {
        if (err && err.code === "23505") {
            return res.status(409).json({ success: false, message: "Duplicate check-in blocked safely." });
        }
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.employeeCheckOut = async (req, res) => {
    try {
        if (!req.employee) {
            return res.status(404).json({ success: false, message: "Employee profile not found." });
        }
        const empId = req.employee.employee_id;
        const {
            latitude = null,
            longitude = null,
            accuracy = null,
            location_consent = false,
            daily_summary = "",
            completed_tasks = "",
            pending_tasks = ""
        } = req.body || {};

        // Look up latest open session first (handles overnight shifts crossing midnight!)
        const openRows = await supabase.rest("attendance", {
            query: `select=*&employee_id=eq.${encodeURIComponent(empId)}&check_in=not.is.null&check_out=is.null&order=check_in.desc&limit=1`
        });
        const record = openRows && openRows[0];
        if (!record) {
            return res.status(400).json({
                success: false,
                code: "NO_ACTIVE_CHECKIN",
                message: "No active check-in session found. You must check in before checking out."
            });
        }

        const { timezone, shift } = await loadCompanyContext(empId);
        const now = new Date();
        const checkInDate = new Date(record.check_in);

        // Close any open break cleanly on checkout
        const openBreaks = await supabase.rest("attendance_breaks", {
            query: `select=*&attendance_id=eq.${encodeURIComponent(record.attendance_id)}&break_end=is.null`
        }).catch(() => []);
        let totalUnpaidBreakMin = Number(record.break_minutes || 0);
        for (const br of openBreaks || []) {
            const dur = Math.max(0, Math.round((now - new Date(br.break_start)) / 60000));
            await supabase.rest("attendance_breaks", {
                method: "PATCH",
                query: `break_id=eq.${encodeURIComponent(br.break_id)}`,
                body: { break_end: now.toISOString(), duration_min: dur }
            }).catch(() => {});
            if (!br.is_paid) totalUnpaidBreakMin += dur;
        }

        const grossHours = Math.max(0, Number(((now - checkInDate) / 3600000).toFixed(2)));
        const netHours = Math.max(0, Number((grossHours - (totalUnpaidBreakMin / 60)).toFixed(2)));

        const scheduledHours = Number(shift.min_full_day_hours || 8);
        const halfDayHours = Number(shift.min_half_day_hours || 4);
        const overtimeHours = shift.overtime_eligible && netHours > scheduledHours
            ? Number((netHours - scheduledHours).toFixed(2))
            : 0;

        let nextStatus = record.attendance_status || "Present";
        if (netHours < halfDayHours) {
            nextStatus = "Early Checkout";
        } else if (netHours < scheduledHours && nextStatus === "Present") {
            nextStatus = "Half Day";
        } else if (overtimeHours >= 0.5 && ["Present", "Field Duty"].includes(nextStatus)) {
            nextStatus = "Overtime";
        }

        const isOvernightCross = getIstDateString(now, timezone) !== record.attendance_date;
        const hasCoords = location_consent === true && latitude !== null && longitude !== null
            && !Number.isNaN(Number(latitude)) && !Number.isNaN(Number(longitude));

        const updated = await supabase.rest("attendance", {
            method: "PATCH",
            query: `attendance_id=eq.${encodeURIComponent(record.attendance_id)}`,
            body: {
                check_out: now.toISOString(),
                break_minutes: totalUnpaidBreakMin,
                gross_hours: grossHours,
                working_hours: netHours,
                net_working_hours: netHours,
                overtime_hours: overtimeHours,
                is_overnight: Boolean(record.is_overnight || isOvernightCross),
                daily_summary: daily_summary ? String(daily_summary).trim() : null,
                completed_tasks: completed_tasks ? String(completed_tasks).trim() : null,
                pending_tasks: pending_tasks ? String(pending_tasks).trim() : null,
                check_out_lat: hasCoords ? Number(latitude) : null,
                check_out_lng: hasCoords ? Number(longitude) : null,
                check_out_accuracy: hasCoords && accuracy !== null ? Number(accuracy) : null,
                attendance_status: nextStatus
            }
        });

        if (hasCoords) {
            await supabase.rest("attendance_locations", {
                method: "POST",
                body: {
                    attendance_id: record.attendance_id,
                    employee_id: empId,
                    event_type: "Check-Out",
                    latitude: Number(latitude),
                    longitude: Number(longitude),
                    accuracy_m: accuracy !== null ? Number(accuracy) : null,
                    consent_given: true
                }
            }).catch(() => {});
        }

        const admins = await supabase.rest("users", {
            query: "select=user_id&role=in.(Super%20Administrator,Administrator)&account_status=eq.Active"
        }).catch(() => []);
        for (const a of admins || []) {
            await supabase.rest("notifications", {
                method: "POST",
                body: {
                    user_id: a.user_id,
                    title: "Employee Checked Out",
                    message: `${req.user.full_name} checked out (${netHours}h net, OT ${overtimeHours}h).`,
                    notification_type: "attendance_checkout",
                    metadata: { attendance_id: record.attendance_id, net_hours: netHours }
                }
            }).catch(() => {});
        }

        return res.status(200).json({
            success: true,
            message: `Checked out successfully (${netHours}h net working duration).`,
            summary: { grossHours, breakMinutes: totalUnpaidBreakMin, netHours, overtimeHours, status: nextStatus },
            attendance: updated && updated[0]
        });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.startBreak = async (req, res) => {
    try {
        if (!req.employee) return res.status(404).json({ success: false, message: "Employee profile not found." });
        const empId = req.employee.employee_id;

        const openAtt = await supabase.rest("attendance", {
            query: `select=*&employee_id=eq.${encodeURIComponent(empId)}&check_in=not.is.null&check_out=is.null&order=check_in.desc&limit=1`
        });
        if (!openAtt || !openAtt[0]) {
            return res.status(400).json({ success: false, message: "Check in first before starting a break." });
        }

        const activeBreaks = await supabase.rest("attendance_breaks", {
            query: `select=*&attendance_id=eq.${encodeURIComponent(openAtt[0].attendance_id)}&break_end=is.null&limit=1`
        });
        if (activeBreaks && activeBreaks[0]) {
            return res.status(409).json({ success: false, message: "You are already on an active break.", breakRecord: activeBreaks[0] });
        }

        const inserted = await supabase.rest("attendance_breaks", {
            method: "POST",
            body: {
                attendance_id: openAtt[0].attendance_id,
                employee_id: empId,
                break_start: new Date().toISOString(),
                is_paid: Boolean(req.body && req.body.is_paid),
                notes: req.body && req.body.notes ? String(req.body.notes).trim() : null
            }
        });
        return res.status(201).json({ success: true, message: "Break started.", breakRecord: inserted && inserted[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.endBreak = async (req, res) => {
    try {
        if (!req.employee) return res.status(404).json({ success: false, message: "Employee profile not found." });
        const empId = req.employee.employee_id;

        const activeBreaks = await supabase.rest("attendance_breaks", {
            query: `select=*&employee_id=eq.${encodeURIComponent(empId)}&break_end=is.null&order=break_start.desc&limit=1`
        });
        const br = activeBreaks && activeBreaks[0];
        if (!br) {
            return res.status(400).json({ success: false, message: "No active break found." });
        }

        const now = new Date();
        const durationMin = Math.max(0, Math.round((now - new Date(br.break_start)) / 60000));
        const updated = await supabase.rest("attendance_breaks", {
            method: "PATCH",
            query: `break_id=eq.${encodeURIComponent(br.break_id)}`,
            body: { break_end: now.toISOString(), duration_min: durationMin }
        });

        if (!br.is_paid) {
            const attRows = await supabase.rest("attendance", {
                query: `select=break_minutes&attendance_id=eq.${encodeURIComponent(br.attendance_id)}&limit=1`
            });
            const prevMin = Number((attRows && attRows[0] && attRows[0].break_minutes) || 0);
            await supabase.rest("attendance", {
                method: "PATCH",
                query: `attendance_id=eq.${encodeURIComponent(br.attendance_id)}`,
                body: { break_minutes: prevMin + durationMin }
            });
        }

        return res.status(200).json({
            success: true,
            message: `Break ended (${durationMin} min).`,
            breakRecord: updated && updated[0]
        });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.requestCorrection = async (req, res) => {
    try {
        if (!req.employee) return res.status(404).json({ success: false, message: "Employee profile not found." });
        const { target_date, requested_in, requested_out, requested_status, reason, attendance_id } = req.body;
        if (!target_date || !reason) {
            return res.status(400).json({ success: false, message: "Target date and reason are required." });
        }

        let prevValues = {};
        let matchedId = attendance_id || null;
        if (!matchedId) {
            const rows = await supabase.rest("attendance", {
                query: `select=*&employee_id=eq.${encodeURIComponent(req.employee.employee_id)}&attendance_date=eq.${encodeURIComponent(target_date)}&limit=1`
            });
            if (rows && rows[0]) {
                matchedId = rows[0].attendance_id;
                prevValues = rows[0];
            }
        }

        const inserted = await supabase.rest("attendance_corrections", {
            method: "POST",
            body: {
                attendance_id: matchedId,
                employee_id: req.employee.employee_id,
                target_date,
                requested_in: requested_in || null,
                requested_out: requested_out || null,
                requested_status: requested_status || null,
                reason: String(reason).trim(),
                previous_values: prevValues,
                status: "Pending"
            }
        });

        const admins = await supabase.rest("users", {
            query: "select=user_id&role=in.(Super%20Administrator,Administrator)&account_status=eq.Active"
        }).catch(() => []);
        for (const a of admins || []) {
            await supabase.rest("notifications", {
                method: "POST",
                body: {
                    user_id: a.user_id,
                    title: "Attendance Correction Requested",
                    message: `${req.user.full_name} requested attendance correction for ${target_date}.`,
                    notification_type: "attendance_correction",
                    metadata: { correction_id: inserted && inserted[0] && inserted[0].correction_id }
                }
            }).catch(() => {});
        }

        return res.status(201).json({ success: true, correction: inserted && inserted[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.getEmployeeCalendar = async (req, res) => {
    try {
        const targetEmployeeId = (["Super Administrator", "Administrator"].includes(req.user.role) && req.query.employee_id)
            ? req.query.employee_id
            : (req.employee && req.employee.employee_id);
        if (!targetEmployeeId) {
            return res.status(400).json({ success: false, message: "Employee identifier required." });
        }

        const istNow = getIstParts(new Date());
        const month = Number(req.query.month || istNow.month);
        const year = Number(req.query.year || istNow.year);
        const startStr = `${year}-${String(month).padStart(2, "0")}-01`;
        const lastDay = new Date(year, month, 0).getDate();
        const endStr = `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;

        const [records, leaves, holidays, corrections, { shift, timezone }] = await Promise.all([
            supabase.rest("attendance", {
                query: `select=*&employee_id=eq.${encodeURIComponent(targetEmployeeId)}&attendance_date=gte.${startStr}&attendance_date=lte.${endStr}&order=attendance_date.asc`
            }),
            supabase.rest("leave_requests", {
                query: `select=*,leave_types(name,code,is_paid)&employee_id=eq.${encodeURIComponent(targetEmployeeId)}&status=eq.Approved&start_date=lte.${endStr}&end_date=gte.${startStr}`
            }),
            supabase.rest("holidays", {
                query: `select=*&holiday_date=gte.${startStr}&holiday_date=lte.${endStr}`
            }),
            supabase.rest("attendance_corrections", {
                query: `select=*&employee_id=eq.${encodeURIComponent(targetEmployeeId)}&target_date=gte.${startStr}&target_date=lte.${endStr}&order=created_at.desc`
            }),
            loadCompanyContext(targetEmployeeId)
        ]);

        const recMap = new Map((records || []).map((r) => [r.attendance_date, r]));
        const holMap = new Map((holidays || []).map((h) => [h.holiday_date, h]));
        const weeklyOffDays = new Set((shift.weekly_offs || ["Sunday"]).map((d) => String(d).toLowerCase()));

        let creditedDays = 0;
        let eligibleWorkingDays = 0;
        let totalNetHours = 0;
        let totalOvertimeHours = 0;
        const calendarDays = [];

        for (let d = 1; d <= lastDay; d++) {
            const iso = `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
            const dayName = new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long" }).toLowerCase();
            const isWeeklyOff = weeklyOffDays.has(dayName);
            const holiday = holMap.get(iso) || null;
            const rec = recMap.get(iso) || null;
            const isFuture = iso > istNow.dateStr;

            let dayStatus = rec ? rec.attendance_status : null;
            if (!dayStatus) {
                if (holiday) dayStatus = "Holiday";
                else if (isWeeklyOff) dayStatus = "Weekly Off";
                else if (!isFuture) dayStatus = "Absent";
                else dayStatus = "Scheduled";
            }

            if (!isWeeklyOff && !holiday && !isFuture) {
                eligibleWorkingDays += 1;
                if (["Present", "Late", "Overtime", "Work From Home", "Field Duty", "On Leave"].includes(dayStatus)) {
                    creditedDays += 1;
                } else if (dayStatus === "Half Day") {
                    creditedDays += 0.5;
                }
            }

            if (rec) {
                totalNetHours += Number(rec.net_working_hours || rec.working_hours || 0);
                totalOvertimeHours += Number(rec.overtime_hours || 0);
            }

            calendarDays.push({
                date: iso,
                day: d,
                status: dayStatus,
                attendance: rec,
                holiday,
                corrections: (corrections || []).filter((c) => c.target_date === iso)
            });
        }

        const attendancePct = eligibleWorkingDays > 0
            ? Number(((creditedDays / eligibleWorkingDays) * 100).toFixed(1))
            : 100;

        return res.status(200).json({
            success: true,
            timezone,
            month,
            year,
            summary: {
                eligibleWorkingDays,
                creditedDays,
                attendancePercentage: attendancePct,
                totalNetHours: Number(totalNetHours.toFixed(2)),
                totalOvertimeHours: Number(totalOvertimeHours.toFixed(2))
            },
            calendarDays,
            leaves: leaves || [],
            holidays: holidays || []
        });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

// ================= ADMIN ATTENDANCE MONITORING, SHIFTS & GEOFENCE LOCATIONS =================
exports.getAdminLiveAttendance = async (req, res) => {
    try {
        const targetDate = req.query.date || getIstDateString(new Date());
        const [employees, attendanceRows, corrections, activeBreaks, locations, shifts] = await Promise.all([
            supabase.rest("employees", { query: "select=employee_id,employee_code,department,designation,employee_status,shift_id,work_location_id,users(full_name,email,profile_image)&employee_status=neq.Archived" }),
            supabase.rest("attendance", { query: `select=*,employees(employee_code,department,designation,users(full_name,profile_image)),shifts(shift_name),work_locations(location_name)&order=attendance_date.desc,check_in.desc&limit=300` }),
            supabase.rest("attendance_corrections", { query: "select=*,employees(employee_code,department,users(full_name))&order=created_at.desc&limit=100" }),
            supabase.rest("attendance_breaks", { query: "select=*&break_end=is.null" }),
            supabase.rest("work_locations", { query: "select=*&order=location_name.asc" }),
            supabase.rest("shifts", { query: "select=*&order=created_at.asc" })
        ]);

        const dayRows = (attendanceRows || []).filter((a) => a.attendance_date === targetDate);
        const onBreakEmpSet = new Set((activeBreaks || []).map((b) => b.employee_id));

        const summary = {
            date: targetDate,
            totalEmployees: (employees || []).length,
            presentToday: dayRows.filter((a) => ["Present", "Late", "Overtime", "Work From Home", "Field Duty"].includes(a.attendance_status)).length,
            absentToday: Math.max(0, (employees || []).filter((e) => e.employee_status === "Active").length - dayRows.length),
            lateArrivals: dayRows.filter((a) => a.attendance_status === "Late").length,
            onLeave: dayRows.filter((a) => a.attendance_status === "On Leave").length,
            onFieldDuty: dayRows.filter((a) => a.attendance_status === "Field Duty").length,
            currentlyWorking: dayRows.filter((a) => a.check_in && !a.check_out && !onBreakEmpSet.has(a.employee_id)).length,
            onBreak: onBreakEmpSet.size,
            checkedOut: dayRows.filter((a) => Boolean(a.check_out)).length,
            pendingApprovals: (corrections || []).filter((c) => c.status === "Pending").length + dayRows.filter((a) => a.approval_status === "Pending").length,
            missingCheckouts: (attendanceRows || []).filter((a) => a.attendance_date < targetDate && a.check_in && !a.check_out).length,
            totalOvertimeHours: Number(dayRows.reduce((s, a) => s + Number(a.overtime_hours || 0), 0).toFixed(2))
        };

        return res.status(200).json({
            success: true,
            summary,
            attendance: attendanceRows || [],
            corrections: corrections || [],
            locations: locations || [],
            shifts: shifts || []
        });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.adminUpdateAttendance = async (req, res) => {
    try {
        const { id } = req.params;
        const { reason, attendance_status, approval_status, check_in, check_out, working_hours, overtime_hours, notes } = req.body;
        if (!reason || !String(reason).trim()) {
            return res.status(400).json({ success: false, message: "Mandatory reason is required for administrative attendance modifications." });
        }

        const prevRows = await supabase.rest("attendance", { query: `select=*&attendance_id=eq.${encodeURIComponent(id)}&limit=1` });
        if (!prevRows || !prevRows[0]) {
            return res.status(404).json({ success: false, message: "Attendance record not found." });
        }
        const prev = prevRows[0];

        const patch = {
            approved_by: req.user.user_id
        };
        if (attendance_status !== undefined) patch.attendance_status = attendance_status;
        if (approval_status !== undefined) patch.approval_status = approval_status;
        if (check_in !== undefined) patch.check_in = check_in;
        if (check_out !== undefined) patch.check_out = check_out;
        if (working_hours !== undefined) {
            patch.working_hours = Number(working_hours);
            patch.net_working_hours = Number(working_hours);
        }
        if (overtime_hours !== undefined) patch.overtime_hours = Number(overtime_hours);
        if (notes !== undefined) patch.notes = notes;

        const updated = await supabase.rest("attendance", {
            method: "PATCH",
            query: `attendance_id=eq.${encodeURIComponent(id)}`,
            body: patch
        });

        await supabase.rest("activity_logs", {
            method: "POST",
            body: {
                actor_id: req.user.user_id,
                action: "Modified Attendance",
                entity_type: "attendance",
                entity_id: id,
                details: { reason: String(reason).trim(), previous_values: prev, updated_values: patch }
            }
        }).catch(() => {});

        return res.status(200).json({ success: true, attendance: updated && updated[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.adminManualAttendance = async (req, res) => {
    try {
        const { employee_id, attendance_date, attendance_status, check_in, check_out, working_hours, overtime_hours, reason, notes } = req.body;
        if (!employee_id || !attendance_date || !reason) {
            return res.status(400).json({ success: false, message: "Employee, date, and reason are required." });
        }

        const inserted = await supabase.rest("attendance", {
            method: "POST",
            prefer: "return=representation,resolution=merge-duplicates",
            query: "on_conflict=employee_id,attendance_date",
            body: {
                employee_id,
                attendance_date,
                attendance_status: attendance_status || "Present",
                check_in: check_in || null,
                check_out: check_out || null,
                working_hours: working_hours !== undefined ? Number(working_hours) : null,
                net_working_hours: working_hours !== undefined ? Number(working_hours) : null,
                overtime_hours: overtime_hours ? Number(overtime_hours) : 0,
                approval_status: "Approved",
                approved_by: req.user.user_id,
                notes: notes || `Manual entry: ${reason}`
            }
        });

        await supabase.rest("activity_logs", {
            method: "POST",
            body: {
                actor_id: req.user.user_id,
                action: "Manual Attendance Entry",
                entity_type: "attendance",
                entity_id: inserted && inserted[0] && inserted[0].attendance_id,
                details: { employee_id, attendance_date, reason }
            }
        }).catch(() => {});

        return res.status(201).json({ success: true, attendance: inserted && inserted[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.adminReviewCorrection = async (req, res) => {
    try {
        const { id } = req.params;
        const { status, reviewer_remarks } = req.body;
        if (!["Approved", "Rejected"].includes(status)) {
            return res.status(400).json({ success: false, message: "Decision must be Approved or Rejected." });
        }

        const rows = await supabase.rest("attendance_corrections", {
            query: `select=*,employees(user_id,users(full_name,email))&correction_id=eq.${encodeURIComponent(id)}&limit=1`
        });
        const corr = rows && rows[0];
        if (!corr) return res.status(404).json({ success: false, message: "Correction request not found." });

        const updatedCorr = await supabase.rest("attendance_corrections", {
            method: "PATCH",
            query: `correction_id=eq.${encodeURIComponent(id)}`,
            body: {
                status,
                reviewed_by: req.user.user_id,
                reviewer_remarks: reviewer_remarks || null,
                reviewed_at: new Date().toISOString()
            }
        });

        if (status === "Approved") {
            const attPatch = {
                approval_status: "Approved",
                approved_by: req.user.user_id
            };
            if (corr.requested_in) attPatch.check_in = corr.requested_in;
            if (corr.requested_out) attPatch.check_out = corr.requested_out;
            if (corr.requested_status) attPatch.attendance_status = corr.requested_status;

            if (corr.attendance_id) {
                await supabase.rest("attendance", {
                    method: "PATCH",
                    query: `attendance_id=eq.${encodeURIComponent(corr.attendance_id)}`,
                    body: attPatch
                });
            } else {
                await supabase.rest("attendance", {
                    method: "POST",
                    body: {
                        employee_id: corr.employee_id,
                        attendance_date: corr.target_date,
                        attendance_status: corr.requested_status || "Present",
                        ...attPatch
                    }
                });
            }
        }

        if (corr.employees && corr.employees.user_id) {
            await supabase.rest("notifications", {
                method: "POST",
                body: {
                    user_id: corr.employees.user_id,
                    title: `Attendance Correction ${status}`,
                    message: `Your correction request for ${corr.target_date} was ${status.toLowerCase()}.`,
                    notification_type: "attendance_correction",
                    metadata: { correction_id: id }
                }
            }).catch(() => {});

            if (status === "Approved" && corr.employees.users && corr.employees.users.email) {
                const siteUrl = getPublicSiteUrl(req, { required: false }) || "";
                await sendTemplatedEmail({
                    to: corr.employees.users.email,
                    subject: `LAVISH Attendance Correction Approved — ${corr.target_date}`,
                    template: "attendance-correction",
                    vars: {
                        SITE_URL: siteUrl,
                        FULL_NAME: corr.employees.users.full_name || "Team Member",
                        TARGET_DATE: corr.target_date,
                        PORTAL_URL: siteUrl ? `${siteUrl}/pages/employee/employee-dashboard.html#cal-attendance` : "/pages/employee/employee-dashboard.html#cal-attendance"
                    }
                }).catch(() => {});
            }
        }

        await supabase.rest("activity_logs", {
            method: "POST",
            body: {
                actor_id: req.user.user_id,
                action: `${status} Attendance Correction`,
                entity_type: "attendance_corrections",
                entity_id: id,
                details: { reviewer_remarks }
            }
        }).catch(() => {});

        return res.status(200).json({ success: true, correction: updatedCorr && updatedCorr[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.upsertShift = async (req, res) => {
    try {
        const { shift_id, shift_name, shift_type, start_time, end_time, grace_minutes, break_minutes, min_full_day_hours, min_half_day_hours, overtime_eligible, is_overnight, weekly_offs } = req.body;
        if (!shift_name || !start_time || !end_time) {
            return res.status(400).json({ success: false, message: "Shift name, start time, and end time are required." });
        }
        const payload = {
            shift_name: String(shift_name).trim(),
            shift_type: shift_type || "Standard",
            start_time,
            end_time,
            grace_minutes: Number(grace_minutes ?? 15),
            break_minutes: Number(break_minutes ?? 60),
            min_full_day_hours: Number(min_full_day_hours ?? 8),
            min_half_day_hours: Number(min_half_day_hours ?? 4),
            overtime_eligible: overtime_eligible !== false,
            is_overnight: Boolean(is_overnight),
            weekly_offs: Array.isArray(weekly_offs) ? weekly_offs : ["Sunday"],
            is_active: true
        };
        const resRows = shift_id
            ? await supabase.rest("shifts", { method: "PATCH", query: `shift_id=eq.${encodeURIComponent(shift_id)}`, body: payload })
            : await supabase.rest("shifts", { method: "POST", body: payload });
        return res.status(shift_id ? 200 : 201).json({ success: true, shift: resRows && resRows[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.upsertWorkLocation = async (req, res) => {
    try {
        const { location_id, location_name, location_type, address, latitude, longitude, allowed_radius, is_active } = req.body;
        if (!location_name || latitude === undefined || longitude === undefined) {
            return res.status(400).json({ success: false, message: "Location name, latitude, and longitude are required." });
        }
        const payload = {
            location_name: String(location_name).trim(),
            location_type: location_type || "Head Office",
            address: address || null,
            latitude: Number(latitude),
            longitude: Number(longitude),
            allowed_radius: Number(allowed_radius || 250),
            is_active: is_active !== false
        };
        const resRows = location_id
            ? await supabase.rest("work_locations", { method: "PATCH", query: `location_id=eq.${encodeURIComponent(location_id)}`, body: payload })
            : await supabase.rest("work_locations", { method: "POST", body: payload });
        return res.status(location_id ? 200 : 201).json({ success: true, location: resRows && resRows[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};
