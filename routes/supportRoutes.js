const express = require("express");
const mongoose = require("mongoose");

const auth = require("../middleware/auth");
const User = require("../models/User");
const SupportMessage = require("../models/SupportMessage");
const Notification = require("../models/Notification");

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


// ==========================================
// إرسال رسالة دعم جديدة من الطالب
// ==========================================

router.post("/", auth, async (req, res) => {
    try {
        const user = await User.findById(req.user.id);

        if (!user) {
            return res.status(404).json({
                message: "المستخدم غير موجود"
            });
        }

        const { subject, message } = req.body;

        if (
            !subject ||
            !message ||
            !message.trim()
        ) {
            return res.status(400).json({
                message: "يرجى كتابة عنوان الرسالة وتفاصيل المشكلة"
            });
        }

        const supportMessage = await SupportMessage.create({
            user: user._id,
            name: user.name,
            email: user.email,
            subject: subject.trim(),
            message: message.trim(),
            replies: []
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


// ==========================================
// جلب محادثات الطالب
// ==========================================

router.get("/my", auth, async (req, res) => {
    try {
        const messages = await SupportMessage.find({
            user: req.user.id
        }).sort({ updatedAt: -1 });

        res.json({
            messages
        });

    } catch (error) {
        console.error("Get student support error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء جلب محادثاتك"
        });
    }
});


// ==========================================
// جلب محادثة معينة للطالب
// ==========================================

router.get("/:id", auth, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({
                message: "رقم المحادثة غير صحيح"
            });
        }

        const supportMessage = await SupportMessage.findOne({
            _id: req.params.id,
            user: req.user.id
        });

        if (!supportMessage) {
            return res.status(404).json({
                message: "المحادثة غير موجودة"
            });
        }

        res.json({
            supportMessage
        });

    } catch (error) {
        console.error("Get support conversation error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء جلب المحادثة"
        });
    }
});


// ==========================================
// رد الطالب داخل المحادثة
// ==========================================

router.post("/:id/reply", auth, async (req, res) => {
    try {
        const { message } = req.body;

        if (!message || !message.trim()) {
            return res.status(400).json({
                message: "اكتب رسالتك أولاً"
            });
        }

        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({
                message: "رقم المحادثة غير صحيح"
            });
        }

        const supportMessage = await SupportMessage.findOne({
            _id: req.params.id,
            user: req.user.id
        });

        if (!supportMessage) {
            return res.status(404).json({
                message: "المحادثة غير موجودة"
            });
        }

        supportMessage.replies.push({
            sender: "student",
            message: message.trim()
        });

        supportMessage.status = "in_progress";

        await supportMessage.save();

        res.json({
            message: "تم إرسال ردك بنجاح",
            supportMessage
        });

    } catch (error) {
        console.error("Student support reply error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء إرسال ردك"
        });
    }
});


// ==========================================
// عرض جميع رسائل الدعم للأدمن
// ==========================================

router.get("/", auth, adminOnly, async (req, res) => {
    try {
        const messages = await SupportMessage.find()
            .populate(
                "user",
                "name email phone grade role createdAt"
            )
            .sort({ updatedAt: -1 });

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


// ==========================================
// رد الأدمن على الطالب + إنشاء إشعار
// ==========================================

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

        const supportMessage = await SupportMessage.findById(
            req.params.id
        );

        if (!supportMessage) {
            return res.status(404).json({
                message: "الرسالة غير موجودة"
            });
        }

        const replyText = reply.trim();

        // إضافة الرد إلى المحادثة
        supportMessage.replies.push({
            sender: "admin",
            message: replyText
        });

        // الاحتفاظ بآخر رد في الحقل القديم
        supportMessage.reply = replyText;

        supportMessage.status = "replied";

        await supportMessage.save();

        // إنشاء إشعار للطالب
        try {
            await Notification.create({
                user: supportMessage.user,
                title: "رد جديد من دعم العملاء",
                message: `تم الرد على رسالتك: ${supportMessage.subject}`,
                type: "support",
                link: `support.html?id=${supportMessage._id}`,
                isRead: false
            });

        } catch (notificationError) {
            console.error(
                "Create support notification error:",
                notificationError
            );
        }

        const populatedMessage = await SupportMessage.findById(
            supportMessage._id
        ).populate(
            "user",
            "name email phone grade role createdAt"
        );

        res.json({
            message: "تم حفظ الرد وإرسال الإشعار",
            supportMessage: populatedMessage
        });

    } catch (error) {
        console.error("Reply support error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء إرسال الرد"
        });
    }
});


// ==========================================
// تغيير حالة الرسالة
// ==========================================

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
        ).populate(
            "user",
            "name email phone grade role createdAt"
        );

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
