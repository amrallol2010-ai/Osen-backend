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

// توقيع رفع ملفات الإدارة
router.post("/signature", auth, adminOnly, async (req, res) => {
    try {
        const { resourceType } = req.body;

        if (!["image", "video", "raw"].includes(resourceType)) {
            return res.status(400).json({
                message: "نوع الملف غير صحيح"
            });
        }

        const timestamp = Math.floor(Date.now() / 1000);

        let folder = "osen-academy";
        let params = {
            timestamp,
            folder
        };

        // إعداد رفع ملفات PDF
        if (resourceType === "raw") {
            folder = "osen-academy/pdfs";

            params = {
                timestamp,
                folder,
                allowed_formats: "pdf"
            };
        }

        const signature = cloudinary.utils.api_sign_request(
            params,
            process.env.CLOUDINARY_API_SECRET
        );

        res.json({
            signature,
            timestamp,
            folder,
            allowedFormats: resourceType === "raw" ? "pdf" : undefined,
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

// توقيع رفع إيصال الدفع للطالب
router.post("/payment-signature", auth, async (req, res) => {
    try {
        const timestamp = Math.floor(Date.now() / 1000);
        const folder = "osen-payment-proofs";
        const allowedFormats = "jpg,jpeg,png,webp";

        const signature = cloudinary.utils.api_sign_request(
            {
                timestamp,
                folder,
                allowed_formats: allowedFormats
            },
            process.env.CLOUDINARY_API_SECRET
        );

        res.json({
            signature,
            timestamp,
            folder,
            allowedFormats,
            cloudName: process.env.CLOUDINARY_CLOUD_NAME,
            apiKey: process.env.CLOUDINARY_API_KEY
        });

    } catch (error) {
        console.error("Payment Signature Error:", error);

        res.status(500).json({
            message: "تعذر تجهيز رفع إيصال الدفع"
        });
    }
});

module.exports = router;
