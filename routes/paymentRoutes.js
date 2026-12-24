const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");
const c = require("../controllers/paymentController");

router.post("/webhook", c.handleWebhook);

router.use(auth);
router.get("/", c.getPayments);
router.post("/create-order", c.createOrder);
router.post("/verify", c.verifyPayment);

module.exports = router;
