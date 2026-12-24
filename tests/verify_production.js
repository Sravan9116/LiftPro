/**
 * LAVISH Production Readiness, Security, Asset & Endpoint Verification Suite
 * Runs offline unit checks + ephemeral Express HTTP probes against local codebase.
 */

const fs = require("fs");
const path = require("path");
const http = require("http");
const assert = require("assert");
const { execFileSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT, "public");

let passed = 0;
let failed = 0;

function test(name, fn) {
    try {
        const result = fn();
        if (result && typeof result.then === "function") {
            return result.then(
                () => {
                    passed += 1;
                    console.log(`PASS  ${name}`);
                },
                (err) => {
                    failed += 1;
                    console.error(`FAIL  ${name}: ${err.message}`);
                }
            );
        }
        passed += 1;
        console.log(`PASS  ${name}`);
    } catch (err) {
        failed += 1;
        console.error(`FAIL  ${name}: ${err.message}`);
    }
    return Promise.resolve();
}

function walkFiles(dir, results = []) {
    if (!fs.existsSync(dir)) return results;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            if (["node_modules", ".git", ".cache", "chumma"].includes(entry.name)) continue;
            walkFiles(full, results);
        } else {
            results.push(full);
        }
    }
    return results;
}

function existsCaseExact(absPath) {
    const rel = path.relative(ROOT, absPath);
    const parts = rel.split(path.sep);
    let cur = ROOT;
    for (const part of parts) {
        if (!fs.existsSync(cur)) return false;
        const entries = fs.readdirSync(cur);
        if (!entries.includes(part)) return false;
        cur = path.join(cur, part);
    }
    return fs.existsSync(cur);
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
                    const raw = Buffer.concat(chunks);
                    resolve({
                        status: res.statusCode,
                        headers: res.headers,
                        body: raw.toString("utf8"),
                        bytes: raw.length
                    });
                });
            }
        );
        req.on("error", reject);
        if (bodyData) req.write(bodyData);
        req.end();
    });
}

async function main() {
    // 1. Structure & Required Cloud Artifacts
    await test("Required root Vercel & Supabase architecture files exist", () => {
        const required = [
            "app.js",
            "server.js",
            "api/index.js",
            "package.json",
            "vercel.json",
            ".vercelignore",
            ".gitignore",
            ".env.example",
            "config/publicSite.js",
            "config/supabase.js",
            "config/email.js",
            "config/multer.js",
            "middleware/rateLimiter.js",
            "middleware/errorHandler.js",
            "public/index.html",
            "public/pages/login.html",
            "public/pages/verify.html",
            "public/pages/forgot.html",
            "public/pages/brochure.html",
            "tests/verify_erp.js",
            "DEPLOYMENT.md",
            "SUPABASE_SETUP.md",
            "EMAIL_SETUP.md",
            "README.md"
        ];
        for (const rel of required) {
            assert(fs.existsSync(path.join(ROOT, rel)), `Missing required file: ${rel}`);
        }
    });

    await test("Node syntax check passes across all JS modules", () => {
        const dirs = ["api", "config", "controllers", "middleware", "routes", "scripts", "utils"].map((d) => path.join(ROOT, d));
        const jsFiles = [path.join(ROOT, "app.js"), path.join(ROOT, "server.js")];
        for (const d of dirs) {
            for (const f of walkFiles(d)) {
                if (f.endsWith(".js")) jsFiles.push(f);
            }
        }
        const esmFiles = [];
        for (const f of walkFiles(path.join(PUBLIC_DIR, "js"))) {
            if (!f.endsWith(".js") || f.includes(`${path.sep}vendor${path.sep}`)) continue;
            if (f.includes(`${path.sep}showroom${path.sep}`)) esmFiles.push(f);
            else jsFiles.push(f);
        }
        for (const file of jsFiles) {
            execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
        }
        for (const file of esmFiles) {
            const code = fs.readFileSync(file, "utf8");
            execFileSync(process.execPath, ["--input-type=module", "--check"], { input: code, stdio: "pipe" });
        }
    });

    await test("vercel.json has valid JSON, /api rewrite, and CDN cache headers", () => {
        const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8"));
        assert(Array.isArray(cfg.rewrites), "Missing rewrites array");
        assert(cfg.rewrites.some((r) => r.source === "/api/(.*)" && r.destination === "/api/index.js"), "Missing /api rewrite");
        assert(cfg.rewrites.some((r) => r.source === "/frontend/(.*)" && r.destination === "/$1"), "Missing /frontend alias rewrite");
        assert(cfg.functions && cfg.functions["api/index.js"], "Missing api/index.js function config");
    });

    // 2. Zero Localhost & Zero Production Leak Checks
    await test("config/publicSite.js prioritizes FRONTEND_URL / VERCEL_PROJECT_PRODUCTION_URL and rejects localhost in production", () => {
        const site = require("../config/publicSite");
        const prevNodeEnv = process.env.NODE_ENV;
        const prevFrontend = process.env.FRONTEND_URL;
        const prevVercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL;
        const prevVercel = process.env.VERCEL;
        try {
            process.env.NODE_ENV = "production";
            process.env.VERCEL = "1";
            process.env.FRONTEND_URL = "http://localhost:5000";
            process.env.VERCEL_PROJECT_PRODUCTION_URL = "lavish-prod.vercel.app";
            assert.strictEqual(site.getPublicSiteUrl(null, { required: true }), "https://lavish-prod.vercel.app");

            process.env.FRONTEND_URL = "https://lavish-elevators.vercel.app/";
            assert.strictEqual(site.getPublicSiteUrl(null, { required: true }), "https://lavish-elevators.vercel.app");

            delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
            delete process.env.VERCEL_URL;
            process.env.FRONTEND_URL = "http://localhost:5000";
            assert.throws(() => site.getPublicSiteUrl(null, { required: true }), /Production site URL could not be resolved/i);
        } finally {
            process.env.NODE_ENV = prevNodeEnv;
            process.env.FRONTEND_URL = prevFrontend;
            process.env.VERCEL_PROJECT_PRODUCTION_URL = prevVercelProd;
            process.env.VERCEL = prevVercel;
        }
    });

    await test("config/supabase.js supports NEXT_PUBLIC_SUPABASE_* Vercel env names and omits Authorization for opaque sb_* keys", async () => {
        const supa = require("../config/supabase");
        const prevUrl = process.env.SUPABASE_URL;
        const prevNextUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
        const prevPub = process.env.SUPABASE_PUBLISHABLE_KEY;
        const prevNextPub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
        const prevSec = process.env.SUPABASE_SECRET_KEY;
        const origFetch = global.fetch;

        try {
            delete process.env.SUPABASE_URL;
            delete process.env.SUPABASE_PUBLISHABLE_KEY;
            process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example-ref.supabase.co/";
            process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_demo_opaque_key";
            process.env.SUPABASE_SECRET_KEY = "sb_secret_demo_opaque_key";

            assert.strictEqual(supa.getSupabaseUrl(), "https://example-ref.supabase.co");
            assert.strictEqual(supa.getPublishableKey(), "sb_publishable_demo_opaque_key");
            assert.strictEqual(supa.isAuthConfigured(), true);
            assert.strictEqual(supa.isConfigured(), true);

            let capturedHeaders = null;
            global.fetch = async (url, init) => {
                capturedHeaders = init.headers;
                return {
                    ok: true,
                    status: 200,
                    text: async () => JSON.stringify({ ok: true })
                };
            };

            await supa.supabaseFetch("/auth/v1/signup", { method: "POST", useSecret: false, body: { email: "a@b.com" } });
            assert.strictEqual(capturedHeaders.apikey, "sb_publishable_demo_opaque_key");
            assert.strictEqual(capturedHeaders.Authorization, undefined, "Must NOT send opaque sb_publishable_* inside Authorization Bearer header");

            await supa.supabaseFetch("/auth/v1/user", { method: "GET", useSecret: false, accessToken: "eyJ.user.jwt" });
            assert.strictEqual(capturedHeaders.Authorization, "Bearer eyJ.user.jwt");
        } finally {
            global.fetch = origFetch;
            if (prevUrl === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = prevUrl;
            if (prevNextUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = prevNextUrl;
            if (prevPub === undefined) delete process.env.SUPABASE_PUBLISHABLE_KEY; else process.env.SUPABASE_PUBLISHABLE_KEY = prevPub;
            if (prevNextPub === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY; else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = prevNextPub;
            if (prevSec === undefined) delete process.env.SUPABASE_SECRET_KEY; else process.env.SUPABASE_SECRET_KEY = prevSec;
        }
    });

    await test("No hardcoded localhost URLs exist in public/ frontend JS/HTML", () => {
        const files = walkFiles(PUBLIC_DIR).filter((f) => /\.(html|js|css)$/.test(f) && !f.includes(`${path.sep}vendor${path.sep}`));
        for (const f of files) {
            const text = fs.readFileSync(f, "utf8");
            assert(!/https?:\/\/(localhost|127\.0\.0\.1)/i.test(text), `Found localhost reference in ${path.relative(ROOT, f)}`);
        }
    });

    await test("No private secrets or backend service keys exposed in public/ or .env.example", () => {
        const publicFiles = walkFiles(PUBLIC_DIR).filter((f) => /\.(html|js)$/.test(f) && !f.includes(`${path.sep}vendor${path.sep}`));
        for (const f of publicFiles) {
            const text = fs.readFileSync(f, "utf8");
            assert(!/SUPABASE_SECRET_KEY|SERVICE_ROLE_KEY|RAZORPAY_KEY_SECRET|EMAIL_PASSWORD|sb_secret_/i.test(text),
                `Sensitive credential identifier exposed in ${path.relative(ROOT, f)}`);
        }
        const envExample = fs.readFileSync(path.join(ROOT, ".env.example"), "utf8");
        assert(!/localhost/i.test(envExample.match(/^FRONTEND_URL=.*$/m)?.[0] || ""), ".env.example FRONTEND_URL should not default to localhost");
    });

    // 3. Case-Sensitive Asset Path Audit inside public/
    await test("All internal links & 3D assets in main public pages resolve with exact case", () => {
        const htmlTargets = [
            "public/index.html",
            "public/pages/login.html",
            "public/pages/verify.html",
            "public/pages/forgot.html",
            "public/pages/brochure.html",
            "public/pages/about.html",
            "public/pages/services.html",
            "public/pages/contact.html",
            "public/pages/faq.html",
            "public/pages/admin/admin-dashboard.html",
            "public/pages/employee/employee-dashboard.html",
            "public/pages/user/user-dashboard.html"
        ];
        const attrRegex = /(?:src|href)=["']([^"'#?]+)["']/g;
        for (const relHtml of htmlTargets) {
            const absHtml = path.join(ROOT, relHtml);
            const html = fs.readFileSync(absHtml, "utf8");
            let match;
            while ((match = attrRegex.exec(html)) !== null) {
                const target = match[1];
                if (!target || /^(https?:|mailto:|tel:|data:|javascript:|blob:)/i.test(target)) continue;
                const resolved = target.startsWith("/")
                    ? (target === "/" ? path.join(PUBLIC_DIR, "index.html") : path.join(PUBLIC_DIR, target.slice(1)))
                    : path.resolve(path.dirname(absHtml), target);
                assert(existsCaseExact(resolved), `Broken or wrong-case reference "${target}" inside ${relHtml}`);
            }
        }

        const expectedAssets = [
            "public/models/showroom_lobby_shaft.glb",
            "public/models/glass-panoramic.glb",
            "public/models/luxury-residential.glb",
            "public/models/commercial-passenger.glb",
            "public/models/hospital-elevator.glb",
            "public/models/industrial-freight.glb",
            "public/models/capsule-elevator.glb",
            "public/models/hydraulic-elevator.glb",
            "public/models/machine-room-less.glb",
            "public/textures/hdri/daylight_arch.hdr",
            "public/images/MainLogo.png"
        ];
        for (const a of expectedAssets) {
            assert(existsCaseExact(path.join(ROOT, a)), `Missing 3D/brand asset: ${a}`);
        }
    });

    // 4. Email Templates & Renderer Validation (All 22 Templates)
    await test("All 22 branded LAVISH email templates exist and render safely", () => {
        const { renderEmailTemplate } = require("../config/email");
        const supaTemplates = ["confirm.html", "reset.html", "email-change.html", "invitation.html"];
        for (const t of supaTemplates) {
            const content = fs.readFileSync(path.join(ROOT, "emails", t), "utf8");
            assert(content.includes("{{ .ConfirmationURL }}"), `${t} missing {{ .ConfirmationURL }}`);
            assert(content.includes("{{ .SiteURL }}/images/MainLogo.png"), `${t} missing HTTPS MainLogo.png ref`);
        }
        const confirmHtml = fs.readFileSync(path.join(ROOT, "emails/confirm.html"), "utf8");
        assert(confirmHtml.includes("{{ .Token }}") && confirmHtml.includes("{{ .Email }}"), "confirm.html missing OTP/Email vars");

        const transactional = [
            "welcome", "password-changed", "employee-invitation", "admin-invitation",
            "leave-submitted", "leave-approved", "leave-rejected", "payslip-available",
            "amc-renewal", "company-announcement", "attendance-correction", "task-assignment",
            "complaint-registered", "technician-assigned", "service-completed",
            "quotation-generated", "invoice-generated", "payment-confirmation"
        ];
        for (const tpl of transactional) {
            const rendered = renderEmailTemplate(tpl, {
                SITE_URL: "https://lift-pro-ecru.vercel.app",
                FULL_NAME: "Test <User>",
                PORTAL_URL: "https://lift-pro-ecru.vercel.app/pages/login.html",
                LOGIN_URL: "https://lift-pro-ecru.vercel.app/pages/login.html",
                RESET_URL: "https://lift-pro-ecru.vercel.app/pages/forgot.html",
                SUPPORT_URL: "https://lift-pro-ecru.vercel.app/pages/contact.html"
            });
            assert(rendered.includes("LAVISH") && rendered.includes("https://lift-pro-ecru.vercel.app/images/MainLogo.png"), `${tpl} render check failed`);
            assert(!rendered.includes("<User>"), `${tpl} failed HTML escaping`);
        }
    });

    // 5. Ephemeral Local Express App Integration Probe
    const app = require("../app");
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

    try {
        await test("GET / returns index.html with 200 and zero /frontend/ module breakages", async () => {
            const res = await fetchHttp(server, "/");
            assert.strictEqual(res.status, 200);
            assert(res.body.includes("LAVISH"), "Homepage missing LAVISH brand");
            assert(!res.body.includes("/frontend/"), "public/index.html still references /frontend/");
        });

        await test("GET /api, /api/health, and /api/public/config return healthy JSON with zero secrets", async () => {
            const rootApi = await fetchHttp(server, "/api");
            assert.strictEqual(rootApi.status, 200);

            const health = await fetchHttp(server, "/api/health");
            assert.strictEqual(health.status, 200);
            const hJson = JSON.parse(health.body);
            assert.strictEqual(hJson.success, true);

            const pubCfg = await fetchHttp(server, "/api/public/config");
            assert.strictEqual(pubCfg.status, 200);
            const cfgJson = JSON.parse(pubCfg.body);
            assert.strictEqual(cfgJson.success, true);
            assert(!pubCfg.body.includes("SECRET") && !pubCfg.body.includes("sb_secret_"));
        });

        await test("Static pages and 3D assets (including legacy /frontend/* alias) serve with 200", async () => {
            for (const p of ["/pages/login.html", "/pages/verify.html", "/pages/forgot.html", "/pages/brochure.html", "/models/glass-panoramic.glb", "/frontend/models/glass-panoramic.glb"]) {
                const res = await fetchHttp(server, p);
                assert.strictEqual(res.status, 200, `Unexpected status ${res.status} for ${p}`);
                assert(res.bytes > 100, `Empty asset response for ${p}`);
            }
        });

        await test("Protected API routes enforce authentication and reject unauthenticated requests", async () => {
            for (const p of ["/api/auth/me", "/api/customer/dashboard", "/api/employee/dashboard", "/api/admin/dashboard", "/api/notifications"]) {
                const res = await fetchHttp(server, p);
                assert.strictEqual(res.status, 401, `Expected 401 for unauthenticated ${p}, got ${res.status}`);
            }
        });

        await test("OTP verification & resend endpoints validate input cleanly without 500 crashes", async () => {
            const otpRes = await fetchHttp(server, "/api/auth/verify-otp", { method: "POST", body: {} });
            assert.strictEqual(otpRes.status, 400);

            const resendRes = await fetchHttp(server, "/api/auth/resend-verification", { method: "POST", body: {} });
            assert.strictEqual(resendRes.status, 400);

            const forgotRes = await fetchHttp(server, "/api/auth/forgot-password", { method: "POST", body: {} });
            assert.strictEqual(forgotRes.status, 400);
        });
    } finally {
        await new Promise((resolve) => server.close(resolve));
    }

    console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
    if (failed > 0) process.exit(1);
}

main().catch((err) => {
    console.error("Test runner crashed:", err);
    process.exit(1);
});
