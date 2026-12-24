const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");
const {
    login,
    verifyOtp,
    resendVerification,
    oauthSync,
    forgotPassword,
    resetPassword,
    getMe
} = require("../controllers/authController");

router.post("/login", login);
router.post("/verify-otp", verifyOtp);
router.post("/resend-verification", resendVerification);
router.post("/oauth/sync", oauthSync);
router.post("/forgot-password", forgotPassword);
router.post("/reset-password", resetPassword);
router.get("/me", auth, getMe);

module.exports = router;
