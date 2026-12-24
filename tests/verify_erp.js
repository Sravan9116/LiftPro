/**
 * LAVISH Enterprise ERP Functional, Security, IST, RBAC, Safety & Migration Verification Suite
 * Exercises real Express routers, middlewares, utility modules & SQL migration integrity using
 * deterministic mocks so no external database mutations occur.
 */

const fs = require("fs");
const path = require("path");
const http = require("http");
const crypto = require("crypto");
const assert = require("assert");

const ROOT = path.resolve(__dirname, "..");
const ist = require("../utils/istTime");
const { requirePermission } = require("../middleware/rbac");
const supabase = require("../config/supabase");

let passed = 0;
let failed = 0;
const results = [];

async function test(name, fn) {
    try {
        await fn();
        passed += 1;
        results.push({ status: "PASS", name });
        console.log(`PASS  ${name}`);
    } catch (err) {
        failed += 1;
        results.push({ status: "FAIL", name, error: err.message });
        console.error(`FAIL  ${name}: ${err.message}`);
    }
}

function fetchHttp(server, reqPath, options = {}) {
    return new Promise((resolve, reject) => {
        const addr = server.address();
        const bodyData = options.body !== undefined ? JSON.stringify(options.body) : null;
        const req = http.request(
            {
                hostname: "127.0.0.1",
                port: addr.port,
                path: reqPath,
                method: options.method || "GET",
                headers: {
                    ...(bodyData ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(bodyData) } : {}),
                    ...(options.headers || {})
                }
            },
            (res) => {
                const chunks = [];
                res.on("data", (c) => chunks.push(c));
                res.on("end", () => {
                    const body = Buffer.concat(chunks).toString("utf8");
                    let json = null;
                    try { json = JSON.parse(body); } catch { /* non-json */ }
                    resolve({ status: res.statusCode, headers: res.headers, body, json });
                });
            }
        );
        req.on("error", reject);
        if (bodyData) req.write(bodyData);
        req.end();
    });
}

async function run() {
    // ================= 1. IST TIMEZONE, GEOFENCING & CURRENCY =================
    await test("IST (Asia/Kolkata) pre-midnight & post-midnight boundary calculation", () => {
        const preMidnight = new Date("2026-06-15T18:25:00Z"); // 23:55:00 IST
        const postMidnight = new Date("2026-06-15T18:35:00Z"); // 00:05:00 IST next day
        assert.strictEqual(ist.getIstDateString(preMidnight), "2026-06-15");
        assert.strictEqual(ist.getIstParts(preMidnight).timeStr, "23:55:00");
        assert.strictEqual(ist.getIstDateString(postMidnight), "2026-06-16");
        assert.strictEqual(ist.getIstParts(postMidnight).timeStr, "00:05:00");
    });

    await test("Late check-in grace threshold in IST & Haversine geofence distance calculation", () => {
        const onTime = new Date("2026-06-15T03:40:00Z"); // 09:10 IST (grace 15m after 09:00)
        const late = new Date("2026-06-15T03:50:00Z");   // 09:20 IST
        assert.strictEqual(ist.isCheckInLate(onTime, "09:00:00", 15), false);
        assert.strictEqual(ist.isCheckInLate(late, "09:00:00", 15), true);

        assert.strictEqual(ist.haversineDistanceMeters(12.9716, 77.5946, 12.9716, 77.5946), 0);
        const dist = ist.haversineDistanceMeters(12.9716, 77.5946, 12.9725, 77.5946);
        assert(dist > 80 && dist < 120, `Expected ~100m distance, got ${dist}m`);
        assert(ist.formatInr(125000).includes("1,25,000.00"), "Expected Indian numbering currency format");
    });

    // ================= 2. RBAC UNIT ENFORCEMENT =================
    await test("RBAC requirePermission blocks Administrator on security:Manage while allowing Super Administrator", () => {
        const mw = requirePermission("security", "Manage");
        let statusCode = 200;
        let nextCalled = false;
        const mockRes = { status(c) { statusCode = c; return this; }, json() { return this; } };

        mw({ user: { role: "Administrator" }, hasPermission: () => false }, mockRes, () => { nextCalled = true; });
        assert.strictEqual(nextCalled, false);
        assert.strictEqual(statusCode, 403);

        nextCalled = false;
        mw({ user: { role: "Super Administrator" }, hasPermission: () => true }, mockRes, () => { nextCalled = true; });
        assert.strictEqual(nextCalled, true);
    });

    // ================= 3. SQL MIGRATIONS & SCHEMA INTEGRITY =================
    await test("Enterprise SQL migrations (002-005) define tables, constraints, RPCs, RLS & realtime", () => {
        const m2 = fs.readFileSync(path.join(ROOT, "database/migrations/002_enterprise_erp_schema.sql"), "utf8");
        const m3 = fs.readFileSync(path.join(ROOT, "database/migrations/003_enterprise_erp_functions.sql"), "utf8");
        const m4 = fs.readFileSync(path.join(ROOT, "database/migrations/004_enterprise_erp_policies.sql"), "utf8");
        const m5 = fs.readFileSync(path.join(ROOT, "database/migrations/005_enterprise_erp_rollback.sql"), "utf8");

        assert(m2.includes("uniq_attendance_open_session"), "Missing partial unique index on open attendance");
        assert(m2.includes("'Super Administrator'"), "Missing Super Administrator role constraint");
        assert(m3.includes("erp_business_date") && m3.includes("erp_apply_stock_transaction") && m3.includes("erp_decide_leave_request"), "Missing ERP PostgreSQL functions/RPCs");
        assert(m4.includes("attendance-photos") && m4.includes("salary-slips") && m4.includes("supabase_realtime"), "Missing private buckets or realtime publication");
        assert(m5.includes("DROP FUNCTION IF EXISTS public.erp_apply_stock_transaction"), "Missing rollback script cleanup");
    });

    await test("ERP Portal HTML files load Chart.js, erp-shell.js & unified dashboard styles", () => {
        for (const p of [
            "public/pages/admin/admin-dashboard.html",
            "public/pages/employee/employee-dashboard.html",
            "public/pages/user/user-dashboard.html"
        ]) {
            const html = fs.readFileSync(path.join(ROOT, p), "utf8");
            assert(html.includes("erp-shell.js") && html.includes("dashboard.css") && html.includes("chart.umd.min.js"), `${p} missing ERP shell dependencies`);
            assert(!html.includes("#32CD32") && !html.includes("limegreen"), `${p} contains deprecated neon lime references`);
        }
    });

    // ================= 4. EXPRESS FULL END-TO-END HTTP + AUTH + WORKFLOW PROBES =================
    const origVerifyAuth = supabase.verifyAuthToken;
    const origRest = supabase.rest;
    const origSupaFetch = supabase.supabaseFetch;

    // Seed synthetic request state without altering real DB
    const mockUsers = {
        "tok-superadmin": { id: "auth-sa", email: "superadmin@lavish.in", user_id: "u-sa", role: "Super Administrator", account_status: "Active", full_name: "Super Admin" },
        "tok-admin": { id: "auth-ad", email: "admin@lavish.in", user_id: "u-ad", role: "Administrator", account_status: "Active", full_name: "Ops Admin" },
        "tok-emp": { id: "auth-em", email: "eng@lavish.in", user_id: "u-em", role: "Employee", account_status: "Active", full_name: "Field Engineer", employee_id: "emp-1", employee_code: "LAV-EMP-0001" },
        "tok-cust": { id: "auth-cu", email: "client@tower.in", user_id: "u-cu", role: "Customer", account_status: "Active", full_name: "Client Owner", customer_id: "cust-1", customer_code: "LAV-CUST-0001" },
        "tok-susp": { id: "auth-su", email: "suspended@lavish.in", user_id: "u-su", role: "Employee", account_status: "Suspended", full_name: "Suspended User" }
    };

    const mockScenario = {
        openSessionExists: false,
        geofenceStrict: false,
        existingLeaves: [],
        payrollStatus: "Draft",
        invoiceStatus: "Unpaid",
        activityLogs: [],
        notifications: [],
        emailsSent: []
    };

    supabase.verifyAuthToken = async (token) => {
        const entry = mockUsers[token];
        if (!entry) {
            const err = new Error("Invalid session token");
            err.statusCode = 401;
            throw err;
        }
        return { id: entry.id, email: entry.email, email_confirmed_at: "2026-01-01T00:00:00Z", app_metadata: { provider: "email" } };
    };

    supabase.rest = async (table, opts = {}) => {
        const q = String(opts.query || "");
        const m = (opts.method || "GET").toUpperCase();

        if (table === "users" && m === "GET") {
            const found = Object.values(mockUsers).find((u) => q.includes(u.id) || q.includes(u.email));
            if (q.includes("role=in.")) return [{ user_id: "u-sa", email: "superadmin@lavish.in", full_name: "Super Admin" }];
            return found ? [found] : [];
        }
        if (table === "role_permissions") {
            return (q.includes("Super%20Administrator") || q.includes("Super Administrator"))
                ? [{ role_name: "Super Administrator", module_key: "security", action_key: "Manage", allowed: true }]
                : [];
        }
        if (table === "employees" && m === "GET") {
            if (q.includes("employee_status=eq.Active")) {
                return [{ employee_id: "emp-1", employee_code: "LAV-EMP-0001", user_id: "u-em", users: { full_name: "Field Engineer", email: "eng@lavish.in" } }];
            }
            return [{
                employee_id: "emp-1",
                user_id: "u-em",
                employee_code: "LAV-EMP-0001",
                designation: "Installation Engineer",
                department: "Engineering",
                shifts: { shift_id: "sh-1", shift_name: "Day", start_time: "09:00:00", end_time: "18:00:00", grace_minutes: 15, min_full_day_hours: 8, min_half_day_hours: 4, is_overnight: false },
                work_locations: { location_id: "loc-1", location_name: "HQ Plant", latitude: 12.9716, longitude: 77.5946, allowed_radius: 250 }
            }];
        }
        if (table === "customers" && m === "GET") {
            return [{ customer_id: "cust-1", user_id: "u-cu", customer_code: "LAV-CUST-0001", building_name: "Skyline Tower", users: { full_name: "Client Owner", email: "client@tower.in" } }];
        }
        if (table === "company_settings") {
            return [{ timezone: "Asia/Kolkata", attendance_policy: { geofence_strict: mockScenario.geofenceStrict } }];
        }
        if (table === "shifts" || table === "work_locations") return [];
        if (table === "attendance" && m === "GET") {
            if (q.includes("attendance_id=eq.")) {
                return [{ attendance_id: "att-1", employee_id: "emp-1", attendance_date: "2026-06-15", attendance_status: "Present" }];
            }
            if (q.includes("check_out=is.null") || q.includes("attendance_date=eq.")) {
                return mockScenario.openSessionExists
                    ? [{ attendance_id: "att-open", employee_id: "emp-1", attendance_date: ist.getIstDateString(new Date()), check_in: new Date(Date.now() - 3600000 * 9).toISOString(), check_out: null }]
                    : [];
            }
            return [{ attendance_id: "att-prev", employee_id: "emp-1", attendance_status: "Present", overtime_hours: 1.5 }];
        }
        if (table === "attendance" && (m === "POST" || m === "PATCH")) {
            return [{ attendance_id: "att-1", employee_id: "emp-1", attendance_status: (opts.body && opts.body.attendance_status) || "Present", ...(opts.body || {}) }];
        }
        if (table === "attendance_breaks") return [];
        if (table === "installations" && m === "GET") {
            return [{ installation_id: "inst-1", lift_id: "lift-1", customer_id: "cust-1", current_stage: 11, stage_name: "Testing and commissioning", customers: { user_id: "u-cu", users: { full_name: "Client Owner", email: "client@tower.in" } } }];
        }
        if (table === "installations" && m === "PATCH") return [{ installation_id: "inst-1", ...(opts.body || {}) }];
        if (table === "installation_progress" && m === "POST") return [{ progress_id: "p-1" }];
        if (table === "lifts" && m === "PATCH") return [{ lift_id: "lift-1", ...(opts.body || {}) }];
        if (table === "leave_types") return [{ leave_type_id: "lt-1", name: "Casual Leave", code: "CL", is_paid: true }];
        if (table === "leave_requests" && m === "GET") return mockScenario.existingLeaves;
        if (table === "leave_requests" && m === "POST") return [{ leave_id: "lv-1" }];
        if (table === "salary_structures") {
            return [{ employee_id: "emp-1", basic_salary: 30000, hra: 10000, travel_allowance: 2000, medical_allowance: 1500, other_allowances: 500, overtime_rate_hr: 200, deductions_config: { pf_configured: 1800, pt_configured: 200 } }];
        }
        if (table === "expenses") return [];
        if (table === "payroll" && m === "GET") {
            if (mockScenario.payrollStatus === "Locked") return [{ payroll_id: "pr-1", payroll_status: "Locked" }];
            return [];
        }
        if (table === "payroll" && m === "POST") return [{ payroll_id: "pr-1", ...(opts.body || {}) }];
        if (table === "invoices" && m === "GET") {
            return [{ invoice_id: "inv-1", invoice_number: "LAV-INV-0001", total_amount: 50000, payment_status: mockScenario.invoiceStatus, customer_id: "cust-1", customers: { user_id: "u-cu", users: { full_name: "Client Owner", email: "client@tower.in" } } }];
        }
        if (table === "invoices" && m === "PATCH") return [{ invoice_id: "inv-1", payment_status: "Paid" }];
        if (table === "payments" && m === "GET") {
            return mockScenario.invoiceStatus === "Paid"
                ? [{ payment_id: "pay-1", invoice_id: "inv-1", razorpay_payment_id: "pay_lavish_1", payment_status: "Verified", amount: 50000 }]
                : [];
        }
        if (table === "payments" && m === "POST") return [{ payment_id: "pay-1", ...(opts.body || {}) }];
        if (table === "amc_contracts" && m === "GET") {
            const soon = new Date(Date.now() + 86400000 * 5).toISOString().slice(0, 10);
            return [{ amc_id: "amc-1", amc_number: "LAV-AMC-0001", contract_type: "Comprehensive", expiry_date: soon, last_reminder_stage: null, customers: { user_id: "u-cu", users: { full_name: "Client Owner", email: "client@tower.in" } } }];
        }
        if (table === "amc_contracts" && m === "PATCH") return [{ amc_id: "amc-1", ...(opts.body || {}) }];
        if (table === "maintenance_schedules" && m === "PATCH") return [];
        if (table === "activity_logs" && m === "POST") { mockScenario.activityLogs.push(opts.body); return [{ log_id: "l-1" }]; }
        if (table === "notifications" && m === "POST") { mockScenario.notifications.push(opts.body); return [{ notification_id: "n-1" }]; }
        return [];
    };

    supabase.supabaseFetch = async (endpoint, opts = {}) => {
        if (endpoint.includes("erp_apply_stock_transaction")) {
            const qty = opts.body && opts.body.p_quantity;
            if (qty > 100) {
                const err = new Error("Insufficient stock available for this outward issue");
                err.statusCode = 400;
                throw err;
            }
            return { available_quantity: 10 - qty };
        }
        return {};
    };

    const app = require("../app");
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

    const prevRazorpaySecret = process.env.RAZORPAY_KEY_SECRET;
    const prevCronSecret = process.env.CRON_SECRET;

    try {
        // Test Case: Role Verification & Cross-Role Isolation + Suspended User Block
        await test("Role isolation denies Customer/Employee access to unauthorized APIs & rejects Suspended accounts", async () => {
            const r1 = await fetchHttp(server, "/api/admin/dashboard", { headers: { Authorization: "Bearer tok-cust" } });
            assert.strictEqual(r1.status, 403);
            const r2 = await fetchHttp(server, "/api/employee/dashboard", { headers: { Authorization: "Bearer tok-cust" } });
            assert.strictEqual(r2.status, 403);
            const r3 = await fetchHttp(server, "/api/admin/payroll", { headers: { Authorization: "Bearer tok-emp" } });
            assert.strictEqual(r3.status, 403);
            const r4 = await fetchHttp(server, "/api/customer/dashboard", { headers: { Authorization: "Bearer tok-emp" } });
            assert.strictEqual(r4.status, 403);
            const r5 = await fetchHttp(server, "/api/admin/permissions", { method: "PUT", headers: { Authorization: "Bearer tok-admin" }, body: { role_name: "Employee", module_key: "payroll", action_key: "View", allowed: false } });
            assert.strictEqual(r5.status, 403);
            const r6 = await fetchHttp(server, "/api/admin/permissions", { headers: { Authorization: "Bearer tok-superadmin" } });
            assert.strictEqual(r6.status, 200);
            const r7 = await fetchHttp(server, "/api/employee/dashboard", { headers: { Authorization: "Bearer tok-susp" } });
            assert.strictEqual(r7.status, 403);
        });

        // Test Case: Duplicate Check-In Blocking + Strict Geofence Reason Enforcement
        await test("Smart attendance blocks duplicate check-in and enforces geofence explanation when strict", async () => {
            mockScenario.openSessionExists = true;
            const dupRes = await fetchHttp(server, "/api/employee/attendance/checkin", {
                method: "POST",
                headers: { Authorization: "Bearer tok-emp" },
                body: { latitude: 12.9716, longitude: 77.5946, location_consent: true }
            });
            assert.strictEqual(dupRes.status, 409);

            mockScenario.openSessionExists = false;
            mockScenario.geofenceStrict = true;
            const farRes = await fetchHttp(server, "/api/employee/attendance/checkin", {
                method: "POST",
                headers: { Authorization: "Bearer tok-emp" },
                body: { latitude: 13.0827, longitude: 80.2707, location_consent: true }
            });
            assert.strictEqual(farRes.status, 400);
            assert.strictEqual(farRes.json.code, "OUT_OF_GEOFENCE_REASON_REQUIRED");

            const allowedWithReason = await fetchHttp(server, "/api/employee/attendance/checkin", {
                method: "POST",
                headers: { Authorization: "Bearer tok-emp" },
                body: { latitude: 13.0827, longitude: 80.2707, location_consent: true, out_of_geofence_reason: "Emergency site call at Skyline" }
            });
            assert.strictEqual(allowedWithReason.status, 201);
            assert.strictEqual(allowedWithReason.json.attendance.approval_status, "Pending");
        });

        // Test Case: Mandatory Admin Attendance Modification Audit Reason
        await test("Admin attendance modification rejects missing reason and logs audit snapshot when provided", async () => {
            const noReason = await fetchHttp(server, "/api/admin/attendance/att-1", {
                method: "PATCH",
                headers: { Authorization: "Bearer tok-admin" },
                body: { attendance_status: "Present" }
            });
            assert.strictEqual(noReason.status, 400);

            mockScenario.activityLogs = [];
            const withReason = await fetchHttp(server, "/api/admin/attendance/att-1", {
                method: "PATCH",
                headers: { Authorization: "Bearer tok-admin" },
                body: { attendance_status: "Overtime", reason: "Verified client handover log" }
            });
            assert.strictEqual(withReason.status, 200);
            assert(mockScenario.activityLogs.some((l) => l.action === "Modified Attendance" && l.details.reason === "Verified client handover log"));
        });

        // Test Case: Installation Stage 12+ Safety Certificate Gate
        await test("Installation Stage 12+ blocks without safety inspection document and passes when attached", async () => {
            const blocked = await fetchHttp(server, "/api/admin/installations/inst-1/stage", {
                method: "PATCH",
                headers: { Authorization: "Bearer tok-admin" },
                body: { stage_number: 12, notes: "Inspection done" }
            });
            assert.strictEqual(blocked.status, 400);
            assert.strictEqual(blocked.json.code, "SAFETY_CERTIFICATE_REQUIRED");

            const approved = await fetchHttp(server, "/api/admin/installations/inst-1/stage", {
                method: "PATCH",
                headers: { Authorization: "Bearer tok-admin" },
                body: { stage_number: 12, safety_inspection_doc: "https://storage.supabase.co/signed-cert.pdf", notes: "Inspector signed" }
            });
            assert.strictEqual(approved.status, 200);
            assert.strictEqual(approved.json.installation.current_stage, 12);
        });

        // Test Case: Overlapping Leave Blocking & Negative Stock Prevention
        await test("Leave application blocks overlapping date ranges and stock RPC guards prevent negative inventory", async () => {
            mockScenario.existingLeaves = [{ leave_id: "lv-old", start_date: "2026-07-10", end_date: "2026-07-12", status: "Approved" }];
            const overlap = await fetchHttp(server, "/api/employee/leave", {
                method: "POST",
                headers: { Authorization: "Bearer tok-emp" },
                body: { leave_type_id: "lt-1", start_date: "2026-07-11", end_date: "2026-07-13", reason: "Personal" }
            });
            assert.strictEqual(overlap.status, 409);

            const stockFail = await fetchHttp(server, "/api/admin/inventory/transactions", {
                method: "POST",
                headers: { Authorization: "Bearer tok-admin" },
                body: { part_id: "part-1", txn_type: "Outward", quantity: 999 }
            });
            assert.strictEqual(stockFail.status, 400);
            assert(stockFail.json.message.includes("Insufficient stock"));
        });

        // Test Case: Configurable Payroll Calculation & Locked Payroll Protection
        await test("Payroll calculation computes configurable allowances/deductions and never overwrites Locked rows", async () => {
            mockScenario.payrollStatus = "Draft";
            const gen = await fetchHttp(server, "/api/admin/payroll/generate", {
                method: "POST",
                headers: { Authorization: "Bearer tok-admin" },
                body: { pay_month: 6, pay_year: 2026, working_days: 26 }
            });
            assert.strictEqual(gen.status, 200);
            assert.strictEqual(gen.json.count, 1);
            const pr = gen.json.payroll[0];
            // Basic 30000 + HRA 10000 + TA 2000 + MA 1500 + Other 500 + (1.5h OT * 200 = 300) = 44300; Ded (1800 + 200) = 2000 => Net 42300
            assert.strictEqual(pr.gross_pay, 44300);
            assert.strictEqual(pr.statutory_deductions, 2000);
            assert.strictEqual(pr.net_pay, 42300);

            mockScenario.payrollStatus = "Locked";
            const lockedGen = await fetchHttp(server, "/api/admin/payroll/generate", {
                method: "POST",
                headers: { Authorization: "Bearer tok-admin" },
                body: { pay_month: 6, pay_year: 2026 }
            });
            assert.strictEqual(lockedGen.status, 200);
            assert.strictEqual(lockedGen.json.count, 0, "Locked payroll rows must never be overwritten");
        });

        // Test Case: Payment Verification HMAC, Idempotency & Cron Secret Guard
        await test("Razorpay HMAC signature verification, double-payment idempotency & Cron secret validation", async () => {
            process.env.RAZORPAY_KEY_SECRET = "test_rzp_secret_key_123";
            const orderId = "order_lavish_1";
            const payId = "pay_lavish_1";
            const badRes = await fetchHttp(server, "/api/payments/verify", {
                method: "POST",
                headers: { Authorization: "Bearer tok-cust" },
                body: { invoice_id: "inv-1", razorpay_order_id: orderId, razorpay_payment_id: payId, razorpay_signature: "tampered" }
            });
            assert.strictEqual(badRes.status, 400);

            const validSig = crypto.createHmac("sha256", process.env.RAZORPAY_KEY_SECRET).update(`${orderId}|${payId}`).digest("hex");
            const goodRes = await fetchHttp(server, "/api/payments/verify", {
                method: "POST",
                headers: { Authorization: "Bearer tok-cust" },
                body: { invoice_id: "inv-1", razorpay_order_id: orderId, razorpay_payment_id: payId, razorpay_signature: validSig }
            });
            assert.strictEqual(goodRes.status, 200);
            assert.strictEqual(goodRes.json.alreadyVerified, undefined);

            mockScenario.invoiceStatus = "Paid";
            const dupPay = await fetchHttp(server, "/api/payments/verify", {
                method: "POST",
                headers: { Authorization: "Bearer tok-cust" },
                body: { invoice_id: "inv-1", razorpay_order_id: orderId, razorpay_payment_id: payId, razorpay_signature: validSig }
            });
            assert.strictEqual(dupPay.status, 200);
            assert.strictEqual(dupPay.json.alreadyVerified, true);

            process.env.CRON_SECRET = "cron_secret_xyz";
            const unauthCron = await fetchHttp(server, "/api/cron/reminders");
            assert.strictEqual(unauthCron.status, 401);
            const authCron = await fetchHttp(server, "/api/cron/reminders", { headers: { Authorization: "Bearer cron_secret_xyz" } });
            assert.strictEqual(authCron.status, 200);
            assert.strictEqual(authCron.json.remindersSent.length, 1);
            assert.strictEqual(authCron.json.remindersSent[0].stage, "7D");
        });
    } finally {
        supabase.verifyAuthToken = origVerifyAuth;
        supabase.rest = origRest;
        supabase.supabaseFetch = origSupaFetch;
        if (prevRazorpaySecret === undefined) delete process.env.RAZORPAY_KEY_SECRET; else process.env.RAZORPAY_KEY_SECRET = prevRazorpaySecret;
        if (prevCronSecret === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = prevCronSecret;
        await new Promise((resolve) => server.close(resolve));
    }

    console.log(`\nERP Suite Summary: ${passed} passed, ${failed} failed.`);
    if (failed > 0) process.exit(1);
}

run().catch((err) => {
    console.error("ERP test suite crashed:", err);
    process.exit(1);
});
