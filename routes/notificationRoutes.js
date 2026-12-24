const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");
const c = require("../controllers/notificationController");

router.use(auth);
router.get("/", c.getNotifications);
router.patch("/read-all", c.markAllRead);
router.patch("/:id/read", c.markAsRead);

module.exports = router;
