const express = require("express");
const mongoose = require("mongoose");

const Notification = require("../models/Notification");
const auth = require("../middleware/auth");

const router = express.Router();

// جلب إشعارات المستخدم الحالي
router.get("/", auth, async (req, res) => {
    try {
        const notifications = await Notification.find({
            user: req.user.id
        }).sort({ createdAt: -1 });

        const unreadCount = await Notification.countDocuments({
            user: req.user.id,
            isRead: false
        });

        res.json({
            notifications,
            unreadCount
        });

    } catch (error) {
        console.error("Get notifications error:", error.message);

        res.status(500).json({
            message: "حدث خطأ أثناء جلب الإشعارات"
        });
    }
});

// تحديد إشعار كمقروء
router.patch("/:id/read", auth, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({
                message: "معرف الإشعار غير صحيح"
            });
        }

        const notification = await Notification.findOneAndUpdate(
            {
                _id: req.params.id,
                user: req.user.id
            },
            {
                isRead: true
            },
            {
                new: true
            }
        );

        if (!notification) {
            return res.status(404).json({
                message: "الإشعار غير موجود"
            });
        }

        res.json({
            message: "تم تحديد الإشعار كمقروء",
            notification
        });

    } catch (error) {
        console.error("Read notification error:", error.message);

        res.status(500).json({
            message: "حدث خطأ أثناء تحديث الإشعار"
        });
    }
});

// تحديد جميع الإشعارات كمقروءة
router.patch("/read-all", auth, async (req, res) => {
    try {
        await Notification.updateMany(
            {
                user: req.user.id,
                isRead: false
            },
            {
                isRead: true
            }
        );

        res.json({
            message: "تم تحديد جميع الإشعارات كمقروءة"
        });

    } catch (error) {
        console.error("Read all notifications error:", error.message);

        res.status(500).json({
            message: "حدث خطأ أثناء تحديث الإشعارات"
        });
    }
});

// حذف إشعار
router.delete("/:id", auth, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({
                message: "معرف الإشعار غير صحيح"
            });
        }

        const notification = await Notification.findOneAndDelete({
            _id: req.params.id,
            user: req.user.id
        });

        if (!notification) {
            return res.status(404).json({
                message: "الإشعار غير موجود"
            });
        }

        res.json({
            message: "تم حذف الإشعار بنجاح"
        });

    } catch (error) {
        console.error("Delete notification error:", error.message);

        res.status(500).json({
            message: "حدث خطأ أثناء حذف الإشعار"
        });
    }
});

module.exports = router;
