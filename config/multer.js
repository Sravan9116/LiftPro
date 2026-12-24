const multer = require("multer");

const ALLOWED_MIME_TYPES = new Set([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "application/pdf",
    "application/vnd.dwg",
    "image/vnd.dwg",
    "application/dxf"
]);

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB (Vercel serverless safe limit)

const storage = multer.memoryStorage();

const upload = multer({
    storage,
    limits: {
        fileSize: MAX_UPLOAD_BYTES
    },
    fileFilter: (req, file, cb) => {
        if (file && ALLOWED_MIME_TYPES.has(String(file.mimetype || "").toLowerCase())) {
            return cb(null, true);
        }
        const err = new Error("Unsupported file type. Allowed formats: JPG, PNG, WEBP, PDF.");
        err.code = "INVALID_FILE_TYPE";
        err.statusCode = 400;
        return cb(err);
    }
});

module.exports = upload;
module.exports.ALLOWED_MIME_TYPES = ALLOWED_MIME_TYPES;
module.exports.MAX_UPLOAD_BYTES = MAX_UPLOAD_BYTES;
