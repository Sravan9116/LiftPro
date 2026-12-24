const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");
const employee = require("../middleware/employee");
const upload = require("../config/multer");
const c = require("../controllers/employeeController");
const att = require("../controllers/attendanceController");
const hr = require("../controllers/hrController");
const ops = require("../controllers/operationsController");

router.use(auth, employee);

router.get("/dashboard", c.getDashboard);
router.post("/attendance/checkin", att.employeeCheckIn);
router.post("/attendance/checkout", att.employeeCheckOut);
router.post("/attendance/break/start", att.startBreak);
router.post("/attendance/break/end", att.endBreak);
router.post("/attendance/corrections", att.requestCorrection);
router.get("/attendance/calendar", att.getEmployeeCalendar);

router.get("/leave", hr.getEmployeeLeavesAndBalances);
router.post("/leave", hr.applyLeave);

router.get("/payslips", hr.getEmployeeOwnPayslips);
router.get("/expenses", hr.listExpenses);
router.post("/expenses", hr.submitExpense);

router.get("/installations", ops.listInstallations);
router.post("/installations/:id/progress", ops.updateInstallationStage);

router.patch("/complaints/:id", c.updateComplaint);
router.patch("/services/:id", c.updateService);
router.get("/service-reports", ops.listServiceReports);
router.post("/service-reports", ops.submitServiceReport);

router.get("/material-requests", ops.listEmployeeMaterialRequests);
router.post("/material-requests", ops.submitMaterialRequest);

router.get("/announcements", ops.listAnnouncements);
router.get("/notification-preferences", ops.getNotificationPreferences);
router.put("/notification-preferences", ops.updateNotificationPreferences);

router.post("/upload/sign", c.signUpload);
router.post("/upload/complete", c.completeUpload);
router.post("/upload", upload.single("file"), c.uploadServiceAsset);
router.put("/profile", c.updateProfile);

module.exports = router;
