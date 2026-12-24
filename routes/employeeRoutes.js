const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");
const employee = require("../middleware/employee");
const upload = require("../config/multer");
const c = require("../controllers/employeeController");

router.use(auth, employee);

router.get("/dashboard", c.getDashboard);
router.post("/attendance/checkin", c.checkIn);
router.post("/attendance/checkout", c.checkOut);
router.patch("/complaints/:id", c.updateComplaint);
router.patch("/services/:id", c.updateService);
router.post("/upload/sign", c.signUpload);
router.post("/upload/complete", c.completeUpload);
router.post("/upload", upload.single("file"), c.uploadServiceAsset);
router.put("/profile", c.updateProfile);

module.exports = router;
