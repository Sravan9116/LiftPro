const express = require("express");
const router = express.Router();
const publicController = require("../controllers/publicController");

router.get("/config", publicController.getPublicConfig);
router.get("/models", publicController.getLiftModels);
router.post("/contact", publicController.submitContactMessage);
router.post("/service-request", publicController.submitPublicServiceRequest);
router.post("/quotations", publicController.submitPublicQuotation);

module.exports = router;
