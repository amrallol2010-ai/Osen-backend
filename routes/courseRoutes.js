const express = require("express");
const mongoose = require("mongoose");
const Course = require("../models/Course");
const auth = require("../middleware/auth");

const router = express.Router();

// التحقق من صلاحية المدير
const adminOnly = (req, res, next) => {
    if (req.user.role !== "admin") {
        return res.status(403).json({
            message: "غير مسموح لك بتنفيذ هذه العملية"
        });
    }

    next();
};

// عرض جميع الكورسات المنشورة
router.get("/", async (req, res) => {
    try {
        const courses = await Course.find({
            isPublished: true
        }).sort({ createdAt: -1 });

        res.json(courses);

    } catch (error) {
        res.status(500).json({
            message: "حدث خطأ أثناء جلب الكورسات"
        });
    }
});

// عرض كورس واحد
router.get("/:id", async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({
                message: "رقم الكورس غير صحيح"
            });
        }

        const course = await Course.findOne({
            _id: req.params.id,
            isPublished: true
        });

        if (!course) {
            return res.status(404).json({
                message: "الكورس غير موجود"
            });
        }

        res.json(course);

    } catch (error) {
        res.status(500).json({
            message: "حدث خطأ أثناء جلب الكورس"
        });
    }
});

// إضافة كورس جديد - للمدير فقط
router.post("/", auth, adminOnly, async (req, res) => {
    try {
        const {
            title,
            description,
            grade,
            subject,
            price,
            thumbnail,
            isFree,
            isPublished
        } = req.body;

        if (!title || !grade) {
            return res.status(400).json({
                message: "اسم الكورس والمرحلة مطلوبان"
            });
        }

        const course = await Course.create({
            title,
            description,
            grade,
            subject,
            price: isFree ? 0 : (price || 0),
            thumbnail,
            isFree: Boolean(isFree),
            isPublished: Boolean(isPublished)
        });

        res.status(201).json({
            message: "تم إضافة الكورس بنجاح",
            course
        });

    } catch (error) {
        res.status(500).json({
            message: "حدث خطأ أثناء إضافة الكورس"
        });
    }
});

// تعديل كورس - للمدير فقط
router.put("/:id", auth, adminOnly, async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({
                message: "رقم الكورس غير صحيح"
            });
        }

        const allowedFields = [
            "title",
            "description",
            "grade",
            "subject",
            "price",
            "thumbnail",
            "isFree",
            "isPublished"
        ];

        const updates = {};

        allowedFields.forEach(field => {
            if (req.body[field] !== undefined) {
                updates[field] = req.body[field];
            }
        });

        if (updates.isFree === true) {
            updates.price = 0;
        }

        const course = await Course.findByIdAndUpdate(
            req.params.id,
            updates,
            {
                new: true,
                runValidators: true
            }
        );

        if (!course) {
            return res.status(404).json({
                message: "الكورس غير موجود"
            });
        }

        res.json({
            message: "تم تعديل الكورس بنجاح",
            course
        });

    } catch (error) {
        res.status(500).json({
            message: "حدث خطأ أثناء تعديل الكورس"
        });
    }
});

// حذف كورس - للمدير فقط
router.delete("/:id", auth, adminOnly, async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({
                message: "رقم الكورس غير صحيح"
            });
        }

        const course = await Course.findByIdAndDelete(
            req.params.id
        );

        if (!course) {
            return res.status(404).json({
                message: "الكورس غير موجود"
            });
        }

        res.json({
            message: "تم حذف الكورس بنجاح"
        });

    } catch (error) {
        res.status(500).json({
            message: "حدث خطأ أثناء حذف الكورس"
        });
    }
});

module.exports = router;
