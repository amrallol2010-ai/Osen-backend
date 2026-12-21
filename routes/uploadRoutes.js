const express = require("express");
const multer = require("multer");
const cloudinary = require("../config/cloudinary");
const auth = require("../middleware/auth");

const router = express.Router();

// التحقق من صلاحية المدير
const adminOnly = (req, res, next) => {
    if (!req.user || req.user.role !== "admin") {
        return res.status(403).json({
            message: "غير مسموح لك برفع الملفات"
        });
    }

    next();
};

// استقبال الملفات في الذاكرة
const storage = multer.memoryStorage();

const upload = multer({
    storage,
    limits: {
        fileSize: 100 * 1024 * 1024
    },
    fileFilter: (req, file, cb) => {
        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp",
            "video/mp4",
            "video/webm",
            "video/quicktime"
        ];

        if (!allowedTypes.includes(file.mimetype)) {
            return cb(new Error("نوع الملف غير مدعوم"));
        }

        cb(null, true);
    }
});

// رفع صورة أو فيديو
router.post(
    "/",
    auth,
    adminOnly,
    upload.single("file"),
    async (req, res) => {
        try {
            if (!req.file) {
                return res.status(400).json({
                    message: "لم يتم اختيار أي ملف"
                });
            }

            const isVideo = req.file.mimetype.startsWith("video/");

            const result = await new Promise((resolve, reject) => {
                const stream = cloudinary.uploader.upload_stream(
                    {
                        folder: "osen-academy",
                        resource_type: isVideo ? "video" : "image"
                    },
                    (error, result) => {
                        if (error) {
                            reject(error);
                        } else {
                            resolve(result);
                        }
                    }
                );

                stream.end(req.file.buffer);
            });

            res.status(201).json({
                message: "تم رفع الملف بنجاح",
                url: result.secure_url,
                publicId: result.public_id,
                resourceType: result.resource_type
            });

        } catch (error) {
            console.error("Upload Error:", error);

            res.status(500).json({
                message: "حدث خطأ أثناء رفع الملف"
            });
        }
    }
);

module.exports = router;
