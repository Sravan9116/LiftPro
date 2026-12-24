const supabase = require("../config/supabase");

exports.getComplaints = async (req, res) => {
    try {
        let query = "select=*,customers(customer_code,building_name,users(full_name)),lifts(lift_name,lift_model)&order=created_at.desc";
        if (req.user.role === "Customer" && req.customer) {
            query += `&customer_id=eq.${encodeURIComponent(req.customer.customer_id)}`;
        } else if (req.user.role === "Employee" && req.employee) {
            query += `&assigned_employee=eq.${encodeURIComponent(req.employee.employee_id)}`;
        } else if (!["Super Administrator", "Administrator"].includes(req.user.role)) {
            return res.status(403).json({ success: false, message: "Access denied." });
        }
        const complaints = await supabase.rest("complaints", { query });
        return res.status(200).json({ success: true, complaints: complaints || [] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};
