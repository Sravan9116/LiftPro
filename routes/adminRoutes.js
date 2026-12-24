const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");
const admin = require("../middleware/admin");
const { requirePermission } = require("../middleware/rbac");
const c = require("../controllers/adminController");
const att = require("../controllers/attendanceController");
const hr = require("../controllers/hrController");
const ops = require("../controllers/operationsController");

router.use(auth, admin);

router.get("/dashboard", c.getDashboard);

// Workforce & Organization Metadata
router.get("/org/metadata", hr.getOrgMetadata);
router.post("/departments", requirePermission("employees", "Manage"), hr.createDepartment);
router.post("/designations", requirePermission("employees", "Manage"), hr.createDesignation);
router.post("/branches", requirePermission("employees", "Manage"), hr.createBranch);
router.post("/holidays", requirePermission("leave", "Manage"), hr.createHoliday);
router.delete("/holidays/:id", requirePermission("leave", "Manage"), hr.deleteHoliday);

// Employees Full Lifecycle
router.get("/employees", requirePermission("employees", "View"), c.listEmployees);
router.get("/employees/:id/detail", requirePermission("employees", "View"), hr.getEmployeeDetail);
router.post("/employees", requirePermission("employees", "Create"), hr.createFullEmployee);
router.patch("/employees/:id", requirePermission("employees", "Edit"), c.updateEmployee);
router.post("/employees/:id/lifecycle", requirePermission("employees", "Archive"), hr.changeEmployeeLifecycle);
router.post("/employees/performance", requirePermission("employees", "Edit"), hr.addPerformanceReview);
router.delete("/employees/:id", requirePermission("employees", "Archive"), c.deleteEmployee);

// Attendance Monitoring, Corrections, Shifts & Work Locations
router.get("/attendance", requirePermission("attendance", "View"), c.listAttendance);
router.get("/attendance/live", requirePermission("attendance", "View"), att.getAdminLiveAttendance);
router.get("/attendance/calendar", requirePermission("attendance", "View"), att.getEmployeeCalendar);
router.post("/attendance/manual", requirePermission("attendance", "Edit"), att.adminManualAttendance);
router.patch("/attendance/:id", requirePermission("attendance", "Edit"), att.adminUpdateAttendance);
router.patch("/attendance/corrections/:id", requirePermission("attendance", "Approve"), att.adminReviewCorrection);
router.post("/shifts", requirePermission("attendance", "Manage"), att.upsertShift);
router.post("/work-locations", requirePermission("attendance", "Manage"), att.upsertWorkLocation);

// Leave Approvals
router.get("/leaves", requirePermission("leave", "View"), hr.listAdminLeaves);
router.patch("/leaves/:id", requirePermission("leave", "Approve"), hr.decideLeave);

// Salary Structures, Payroll & Expenses
router.put("/payroll/structures/:employee_id", requirePermission("payroll", "Manage"), hr.upsertSalaryStructure);
router.get("/payroll", requirePermission("payroll", "View"), hr.listAdminPayroll);
router.post("/payroll/generate", requirePermission("payroll", "Create"), hr.generateMonthlyPayroll);
router.patch("/payroll/:id/status", requirePermission("payroll", "Approve"), hr.updatePayrollStatus);
router.get("/expenses", requirePermission("expenses", "View"), hr.listExpenses);
router.post("/expenses", requirePermission("expenses", "Create"), hr.submitExpense);
router.patch("/expenses/:id", requirePermission("expenses", "Approve"), hr.decideExpense);

// Customers, Enquiries & Feedback
router.get("/customers", requirePermission("customers", "View"), c.listCustomers);
router.post("/customers", requirePermission("customers", "Create"), c.createCustomer);
router.patch("/customers/:id", requirePermission("customers", "Edit"), c.updateCustomer);
router.delete("/customers/:id", requirePermission("customers", "Archive"), c.deleteCustomer);
router.get("/enquiries", requirePermission("customers", "View"), ops.listEnquiries);
router.post("/enquiries", requirePermission("customers", "Create"), ops.createEnquiry);
router.patch("/enquiries/:id", requirePermission("customers", "Edit"), ops.updateEnquiry);
router.get("/feedback", requirePermission("customers", "View"), ops.listFeedback);

// Lifts, Models & 14-Stage Installations
router.get("/lifts", requirePermission("elevators", "View"), c.listLifts);
router.post("/lifts", requirePermission("elevators", "Create"), c.createLift);
router.patch("/lifts/:id", requirePermission("elevators", "Edit"), c.updateLift);
router.delete("/lifts/:id", requirePermission("elevators", "Archive"), c.deleteLift);
router.get("/models", requirePermission("elevators", "View"), c.listModels);
router.post("/models", requirePermission("elevators", "Create"), c.createModel);
router.patch("/models/:id", requirePermission("elevators", "Edit"), c.updateModel);
router.delete("/models/:id", requirePermission("elevators", "Archive"), c.deleteModel);
router.get("/installations", requirePermission("installations", "View"), ops.listInstallations);
router.post("/installations", requirePermission("installations", "Create"), ops.createInstallation);
router.patch("/installations/:id/stage", requirePermission("installations", "Edit"), ops.updateInstallationStage);

// Quotations, Complaints, Services, AMC
router.get("/quotations", requirePermission("customers", "View"), c.listQuotations);
router.patch("/quotations/:id", requirePermission("customers", "Edit"), c.updateQuotation);
router.get("/complaints", requirePermission("complaints", "View"), c.listComplaints);
router.patch("/complaints/:id", requirePermission("complaints", "Assign"), c.updateComplaint);
router.get("/technicians/recommend", requirePermission("services", "Assign"), ops.recommendTechnicians);
router.get("/services", requirePermission("services", "View"), c.listServices);
router.post("/services", requirePermission("services", "Create"), c.createService);
router.patch("/services/:id", requirePermission("services", "Edit"), c.updateService);
router.get("/service-reports", requirePermission("services", "View"), ops.listServiceReports);
router.get("/amc", requirePermission("amc", "View"), ops.listAmcAndSchedules);
router.post("/amc", requirePermission("amc", "Create"), ops.createAmcContract);
router.post("/amc/check-renewals", requirePermission("amc", "Manage"), ops.runScheduledReminders);
router.patch("/maintenance-schedules/:id", requirePermission("amc", "Edit"), ops.updateMaintenanceSchedule);

// Inventory, Suppliers, Purchase Orders & Material Requests
router.get("/inventory", requirePermission("inventory", "View"), ops.listInventorySuite);
router.post("/inventory/parts", requirePermission("inventory", "Create"), ops.upsertPart);
router.post("/inventory/transactions", requirePermission("inventory", "Manage"), ops.applyStockTransaction);
router.post("/inventory/suppliers", requirePermission("inventory", "Create"), ops.createSupplier);
router.post("/inventory/purchase-orders", requirePermission("inventory", "Create"), ops.createPurchaseOrder);
router.post("/inventory/purchase-orders/:id/receive", requirePermission("inventory", "Approve"), ops.receivePurchaseOrder);
router.patch("/inventory/material-requests/:id", requirePermission("inventory", "Approve"), ops.decideMaterialRequest);

// Invoices & Reports
router.get("/invoices", requirePermission("invoices", "View"), c.listInvoices);
router.post("/invoices", requirePermission("invoices", "Create"), c.createInvoice);
router.patch("/invoices/:id", requirePermission("invoices", "Edit"), c.updateInvoice);
router.get("/reports", requirePermission("reports", "View"), c.getReports);

// Communication, Security Matrix & Settings
router.get("/contact-messages", requirePermission("customers", "View"), c.listContactMessages);
router.patch("/contact-messages/:id", requirePermission("customers", "Edit"), c.updateContactMessage);
router.get("/support-messages", requirePermission("customers", "View"), c.listSupportMessagesAdmin);
router.post("/support-messages", requirePermission("customers", "Edit"), c.replySupportMessageAdmin);
router.get("/announcements", ops.listAnnouncements);
router.post("/announcements", requirePermission("settings", "Edit"), ops.createAnnouncement);
router.get("/permissions", requirePermission("security", "Manage"), ops.getPermissionsMatrix);
router.put("/permissions", requirePermission("security", "Manage"), ops.updateRolePermission);
router.get("/settings", requirePermission("settings", "View"), c.getSettings);
router.put("/settings", requirePermission("settings", "Manage"), c.updateSettings);
router.get("/activity-logs", requirePermission("reports", "View"), c.listActivityLogs);

module.exports = router;
