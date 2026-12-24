const admin = (req, res, next) => {
    if (!req.user || !["Super Administrator", "Administrator"].includes(req.user.role)) {
        return res.status(403).json({
            success: false,
            message: "Administrator Access Only"
        });
    }
    next();
};

module.exports = admin;
