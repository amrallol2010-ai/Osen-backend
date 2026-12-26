const express = require("express");
const mongoose = require("mongoose");

const auth = require("../middleware/auth");
const User = require("../models/User");
const SupportMessage = require("../models/SupportMessage");

const router = express.Router();

// التحقق من صلاحيات الأدمن
const adminOnly = async (req, res, next) => {
    try {
        const user = await User.findById(req.user.id);

        if (!user || user.role !== "admin") {
            return res.status(403).json({
                message: "غير مسموح لك بالدخول"
            });
        }

        next();

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "حدث خطأ أثناء التحقق من الصلاحيات"
        });
    }
};

// إرسال رسالة دعم من الطالب
router.post("/", auth, async (req, res) => {
    try {
        const user = await User.findById(req.user.id);

        if (!user) {
            return res.status(404).json({
                message: "المستخدم غير موجود"
            });
        }

        const { subject, message } = req.body;

        if (!subject || !message || !message.trim()) {
            return res.status(400).json({
                message: "يرجى كتابة عنوان الرسالة وتفاصيل المشكلة"
            });
        }

        const supportMessage = await SupportMessage.create({
            user: user._id,
            name: user.name,
            email: user.email,
            subject: subject.trim(),
            message: message.trim()
        });

        res.status(201).json({
            message: "تم إرسال رسالتك بنجاح",
            supportMessage
        });

    } catch (error) {
        console.error("Support message error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء إرسال الرسالة"
        });
    }
});

// عرض جميع رسائل الدعم للأدمن
router.get("/", auth, adminOnly, async (req, res) => {
    try {
        const messages = await SupportMessage.find()
            .populate("user", "name email phone grade role createdAt")
            .sort({ createdAt: -1 });

        res.json({
            messages
        });

    } catch (error) {
        console.error("Get support messages error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء جلب الرسائل"
        });
    }
});

// الرد على رسالة
router.patch("/:id/reply", auth, adminOnly, async (req, res) => {
    try {
        const { reply } = req.body;

        if (!reply || !reply.trim()) {
            return res.status(400).json({
                message: "اكتب الرد أولاً"
            });
        }

        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({
                message: "رقم الرسالة غير صحيح"
            });
        }

        const supportMessage = await SupportMessage.findByIdAndUpdate(
            req.params.id,
            {
                reply: reply.trim(),
                status: "replied"
            },
            {
                new: true,
                runValidators: true
            }
        ).populate("user", "name email phone grade role createdAt");

        if (!supportMessage) {
            return res.status(404).json({
                message: "الرسالة غير موجودة"
            });
        }

        res.json({
            message: "تم حفظ الرد بنجاح",
            supportMessage
        });

    } catch (error) {
        console.error("Reply support error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء إرسال الرد"
        });
    }
});

// تغيير حالة الرسالة
router.patch("/:id/status", auth, adminOnly, async (req, res) => {
    try {
        const { status } = req.body;

        const allowedStatuses = [
            "new",
            "in_progress",
            "replied",
            "closed"
        ];

        if (!allowedStatuses.includes(status)) {
            return res.status(400).json({
                message: "حالة الرسالة غير صحيحة"
            });
        }

        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({
                message: "رقم الرسالة غير صحيح"
            });
        }

        const supportMessage = await SupportMessage.findByIdAndUpdate(
            req.params.id,
            { status },
            { new: true }
        ).populate("user", "name email phone grade role createdAt");

        if (!supportMessage) {
            return res.status(404).json({
                message: "الرسالة غير موجودة"
            });
        }

        res.json({
            message: "تم تحديث حالة الرسالة",
            supportMessage
        });

    } catch (error) {
        console.error("Update support status error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء تحديث الحالة"
        });
    }
});

module.exports = router;
