const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");

const logger = require("./config/logger");
const errorHandler = require("./middleware/errorHandler");
const supabase = require("./config/supabase");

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

const app = express();

app.use(cors());
app.use(helmet({ contentSecurityPolicy: false }));
app.use(logger);
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));

// API Routes
app.get("/api/health", (req, res) => {
    res.json({
        success: true,
        service: "LAVISH Lift Management Backend",
        supabaseConfigured: supabase.isConfigured(),
        timestamp: new Date().toISOString()
    });
});

app.use("/api/public", publicRoutes);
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

// Serve Frontend Static Assets & Root Intro Page
const rootDir = path.join(__dirname, "..");
const frontendDir = path.join(rootDir, "frontend");

app.get("/", (req, res) => {
    res.sendFile(path.join(rootDir, "index.html"));
});

app.use("/frontend", express.static(frontendDir));
app.use(express.static(frontendDir));

// API 404 fallback
app.use("/api", (req, res) => {
    res.status(404).json({
        success: false,
        message: "API Route Not Found"
    });
});

app.use(errorHandler);

module.exports = app;
