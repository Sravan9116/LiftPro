const express = require("express");
const router = express.Router();
const ops = require("../controllers/operationsController");

// Vercel Cron endpoint for AMC expiry & maintenance schedule reminders
router.get("/reminders", ops.runScheduledReminders);

module.exports = router;
