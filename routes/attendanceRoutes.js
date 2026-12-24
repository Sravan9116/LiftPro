const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");
const c = require("../controllers/attendanceController");

router.use(auth);
router.get("/", c.getAttendance);
router.get("/calendar", c.getEmployeeCalendar);

module.exports = router;
