const { isProductionRuntime } = require("../config/publicSite");

const errorHandler = (err, req, res, next) => {
    if (res.headersSent) {
        return next(err);
    }

    if (err && err.code === "LIMIT_FILE_SIZE") {
        return res.status(413).json({
            success: false,
            code: "FILE_TOO_LARGE",
            message: "File exceeds the 4 MB upload limit. Please compress or use direct cloud upload."
        });
    }

    if (err && err.code === "INVALID_FILE_TYPE") {
        return res.status(400).json({
            success: false,
            code: "INVALID_FILE_TYPE",
            message: err.message || "Unsupported file format."
        });
    }

    if (err && err.message && err.message.startsWith("CORS:")) {
        return res.status(403).json({
            success: false,
            message: err.message
        });
    }

    const status = err && Number(err.statusCode) >= 400 ? Number(err.statusCode) : 500;
    console.error(`[${req.method} ${req.originalUrl}]`, isProductionRuntime() ? (err && err.message) : (err && (err.stack || err.message)));

    return res.status(status).json({
        success: false,
        message: status >= 500 && isProductionRuntime()
            ? "An unexpected server error occurred."
            : (err && err.message) || "Internal Server Error"
    });
};

module.exports = errorHandler;
