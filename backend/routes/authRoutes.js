const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");
const { login, oauthSync, forgotPassword, resetPassword, getMe } = require("../controllers/authController");

router.post("/login", login);
router.post("/oauth/sync", oauthSync);
router.post("/forgot-password", forgotPassword);
router.post("/reset-password", resetPassword);
router.get("/me", auth, getMe);

module.exports = router;
