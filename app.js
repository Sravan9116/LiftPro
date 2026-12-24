const fs = require("fs");
const path = require("path");

const rootEnv = path.join(__dirname, ".env");
const legacyEnv = path.join(__dirname, "backend", ".env");
if (fs.existsSync(rootEnv)) {
    require("dotenv").config({ path: rootEnv });
} else if (fs.existsSync(legacyEnv)) {
    require("dotenv").config({ path: legacyEnv });
}

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");

const logger = require("./config/logger");
const errorHandler = require("./middleware/errorHandler");
const supabase = require("./config/supabase");
const { getAllowedOrigins, getPublicSiteUrl, isProductionRuntime } = require("./config/publicSite");
const { createRateLimiter } = require("./middleware/rateLimiter");

const authRoutes = require("./routes/authRoutes");
const registerRoutes = require("./routes/registerRoutes");
const publicRoutes = require("./routes/publicRoutes");
const adminRoutes = require("./routes/adminRoutes");
const employeeRoutes = require("./routes/employeeRoutes");
const customerRoutes = require("./routes/customerRoutes");
const complaintRoutes = require("./routes/complaintRoutes");
const serviceRoutes = require("./routes/serviceRoutes");
const attendanceRoutes = require("./routes/attendanceRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const paymentRoutes = require("./routes/paymentRoutes");
const cronRoutes = require("./routes/cronRoutes");

const app = express();
app.set("trust proxy", 1);

// Strict dynamic CORS handling same-origin + verified Vercel/configured domains
app.use((req, res, next) => {
    const allowedOrigins = getAllowedOrigins(req);
    const corsMiddleware = cors({
        origin: (origin, callback) => {
            if (!origin) return callback(null, true);
            if (allowedOrigins.has(origin)) return callback(null, true);
            if (/^https:\/\/[a-z0-9-]+(-[a-z0-9-]+)*\.vercel\.app$/i.test(origin) && !isProductionRuntime()) {
                return callback(null, true);
            }
            if (req.headers.host && origin === `${req.protocol}://${req.headers.host}`) {
                return callback(null, true);
            }
            return callback(new Error("CORS: Origin not allowed by LAVISH security policy."));
        },
        credentials: true
    });
    return corsMiddleware(req, res, next);
});

app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false
}));
app.use(logger);
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));

const authRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 60,
    message: "Too many authentication requests. Please wait a few minutes and try again."
});

const publicFormRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 40,
    message: "Too many submissions received. Please wait a few minutes and try again."
});

// Root API status & health endpoints
app.get("/api", (req, res) => {
    res.json({
        success: true,
        service: "LAVISH Lift Management API",
        status: "online",
        environment: isProductionRuntime() ? "production" : "development"
    });
});

app.get("/api/health", (req, res) => {
    res.json({
        success: true,
        service: "LAVISH Lift Management Backend",
        supabaseConfigured: supabase.isConfigured(),
        siteUrl: getPublicSiteUrl(req, { required: false }),
        environment: isProductionRuntime() ? "production" : "development",
        timestamp: new Date().toISOString()
    });
});

app.use("/api/public/contact", publicFormRateLimiter);
app.use("/api/public/service-request", publicFormRateLimiter);
app.use("/api/public/quotations", publicFormRateLimiter);
app.use("/api/public", publicRoutes);

app.use("/api/auth/login", authRateLimiter);
app.use("/api/auth/register", authRateLimiter);
app.use("/api/auth/verify-otp", authRateLimiter);
app.use("/api/auth/resend-verification", authRateLimiter);
app.use("/api/auth/forgot-password", authRateLimiter);
app.use("/api/auth", registerRoutes);
app.use("/api/auth", authRoutes);

app.use("/api/admin", adminRoutes);
app.use("/api/employee", employeeRoutes);
app.use("/api/customer", customerRoutes);
app.use("/api/complaints", complaintRoutes);
app.use("/api/services", serviceRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/cron", cronRoutes);

// Serve static assets from public/ (including legacy /frontend/* alias)
const publicDir = path.join(__dirname, "public");
const staticOptions = {
    setHeaders: (res, filePath) => {
        if (filePath.endsWith(".glb")) res.setHeader("Content-Type", "model/gltf-binary");
        else if (filePath.endsWith(".gltf")) res.setHeader("Content-Type", "model/gltf+json");
        else if (filePath.endsWith(".ktx2")) res.setHeader("Content-Type", "image/ktx2");
        else if (filePath.endsWith(".wasm")) res.setHeader("Content-Type", "application/wasm");
    }
};

app.get("/", (req, res) => {
    res.sendFile(path.join(publicDir, "index.html"));
});

app.use("/frontend", express.static(publicDir, staticOptions));
app.use(express.static(publicDir, staticOptions));

// Clean API 404 fallback
app.use("/api", (req, res) => {
    res.status(404).json({
        success: false,
        message: "API Route Not Found"
    });
});

// Clean frontend page 404 fallback for direct navigation in Express
app.use((req, res) => {
    res.status(404).sendFile(path.join(publicDir, "index.html"));
});

app.use(errorHandler);

module.exports = app;
