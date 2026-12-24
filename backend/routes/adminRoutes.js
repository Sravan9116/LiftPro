const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");
const admin = require("../middleware/admin");
const c = require("../controllers/adminController");

router.use(auth, admin);

router.get("/dashboard", c.getDashboard);

router.get("/employees", c.listEmployees);
router.post("/employees", c.createEmployee);
router.patch("/employees/:id", c.updateEmployee);
router.delete("/employees/:id", c.deleteEmployee);

router.get("/customers", c.listCustomers);
router.post("/customers", c.createCustomer);
router.patch("/customers/:id", c.updateCustomer);
router.delete("/customers/:id", c.deleteCustomer);

router.get("/lifts", c.listLifts);
router.post("/lifts", c.createLift);
router.patch("/lifts/:id", c.updateLift);
router.delete("/lifts/:id", c.deleteLift);

router.get("/models", c.listModels);
router.post("/models", c.createModel);
router.patch("/models/:id", c.updateModel);
router.delete("/models/:id", c.deleteModel);

router.get("/quotations", c.listQuotations);
router.patch("/quotations/:id", c.updateQuotation);

router.get("/complaints", c.listComplaints);
router.patch("/complaints/:id", c.updateComplaint);

router.get("/services", c.listServices);
router.post("/services", c.createService);
router.patch("/services/:id", c.updateService);

router.get("/attendance", c.listAttendance);

router.get("/invoices", c.listInvoices);
router.post("/invoices", c.createInvoice);
router.patch("/invoices/:id", c.updateInvoice);

router.get("/reports", c.getReports);

router.get("/contact-messages", c.listContactMessages);
router.patch("/contact-messages/:id", c.updateContactMessage);

router.get("/settings", c.getSettings);
router.put("/settings", c.updateSettings);

router.get("/activity-logs", c.listActivityLogs);

module.exports = router;
