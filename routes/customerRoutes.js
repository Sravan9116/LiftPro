const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");
const customer = require("../middleware/customer");
const upload = require("../config/multer");
const c = require("../controllers/customerController");
const ops = require("../controllers/operationsController");

router.use(auth, customer);

router.get("/dashboard", c.getDashboard);
router.put("/profile", c.updateProfile);
router.post("/customizations", c.saveCustomization);
router.get("/customizations/:id", c.getCustomizationById);
router.delete("/customizations/:id", c.deleteCustomization);
router.post("/quotations", c.submitQuotation);
router.post("/complaints", c.submitComplaint);
router.post("/complaints/:id/confirm", ops.customerConfirmComplaint);
router.post("/services", c.requestService);
router.get("/installations", ops.listInstallations);
router.get("/amc", ops.listAmcAndSchedules);
router.get("/feedback", ops.listFeedback);
router.post("/feedback", ops.submitFeedback);
router.get("/announcements", ops.listAnnouncements);
router.get("/notification-preferences", ops.getNotificationPreferences);
router.put("/notification-preferences", ops.updateNotificationPreferences);
router.get("/support-messages", c.getSupportMessages);
router.post("/support-messages", c.postSupportMessage);
router.post("/upload/sign", c.signUpload);
router.post("/upload/complete", c.completeUpload);
router.post("/upload", upload.single("file"), c.uploadDocument);

module.exports = router;
