const superAdmin = (req, res, next) => {
    if (!req.user || req.user.role !== "Super Administrator") {
        return res.status(403).json({
            success: false,
            message: "Super Administrator Access Only"
        });
    }
    next();
};

module.exports = superAdmin;
