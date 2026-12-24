const supabase = require("../config/supabase");

exports.getNotifications = async (req, res) => {
    try {
        const notifications = await supabase.rest("notifications", {
            query: `select=*&user_id=eq.${encodeURIComponent(req.user.user_id)}&order=created_at.desc&limit=50`
        });
        return res.status(200).json({
            success: true,
            notifications: notifications || []
        });
    } catch (err) {
        console.error("getNotifications error:", err);
        return res.status(err.statusCode || 500).json({
            success: false,
            message: err.message || "Failed to load notifications."
        });
    }
};

exports.markAsRead = async (req, res) => {
    try {
        const { id } = req.params;
        const updated = await supabase.rest("notifications", {
            method: "PATCH",
            query: `notification_id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(req.user.user_id)}`,
            body: { is_read: true }
        });
        return res.status(200).json({ success: true, notification: updated && updated[0] });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};

exports.markAllRead = async (req, res) => {
    try {
        await supabase.rest("notifications", {
            method: "PATCH",
            query: `user_id=eq.${encodeURIComponent(req.user.user_id)}&is_read=eq.false`,
            body: { is_read: true }
        });
        return res.status(200).json({ success: true, message: "All notifications marked as read." });
    } catch (err) {
        return res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
};
