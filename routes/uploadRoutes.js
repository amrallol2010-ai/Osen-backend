const express = require("express");
const cloudinary = require("../config/cloudinary");
const auth = require("../middleware/auth");

const router = express.Router();

const adminOnly = (req, res, next) => {
    if (!req.user || req.user.role !== "admin") {
        return res.status(403).json({
            message: "غير مسموح لك برفع الملفات"
        });
    }

    next();
};

// إنشاء توقيع آمن لرفع الصور والفيديوهات مباشرة
router.post("/signature", auth, adminOnly, async (req, res) => {
    try {
        const { resourceType } = req.body;

        if (!["image", "video"].includes(resourceType)) {
            return res.status(400).json({
                message: "نوع الملف غير صحيح"
            });
        }

        const timestamp = Math.floor(Date.now() / 1000);
        const folder = "osen-academy";

        const signature = cloudinary.utils.api_sign_request(
            {
                timestamp,
                folder
            },
            process.env.CLOUDINARY_API_SECRET
        );

        res.json({
            signature,
            timestamp,
            folder,
            cloudName: process.env.CLOUDINARY_CLOUD_NAME,
            apiKey: process.env.CLOUDINARY_API_KEY
        });

    } catch (error) {
        console.error("Cloudinary Signature Error:", error);

        res.status(500).json({
            message: "تعذر تجهيز عملية رفع الملف"
        });
    }
});

module.exports = router;
