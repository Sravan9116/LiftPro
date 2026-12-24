const supabase = require("../config/supabase");

exports.getAttendance = async (req, res) => {
    try {
        let query = "select=*,employees(employee_code,users(full_name))&order=attendance_date.desc";
        if (req.user.role === "Employee" && req.employee) {
            query += `&employee_id=eq.${encodeURIComponent(req.employee.employee_id)}`;
        } else if (req.user.role !== "Administrator") {
            return res.status(403).json({ success: false, message: "Access denied." });
        }
        const attendance = await supabase.rest("attendance", { query });
        return res.status(200).json({ success: true, attendance: attendance || [] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};
