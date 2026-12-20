const express = require("express");
const mongoose = require("mongoose");

const Lesson = require("../models/Lesson");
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

// عرض محاضرات كورس معين
router.get("/course/:courseId", async (req, res) => {
    try {
        const { courseId } = req.params;

        if (!mongoose.isValidObjectId(courseId)) {
            return res.status(400).json({
                message: "رقم الكورس غير صحيح"
            });
        }

        const lessons = await Lesson.find({
            course: courseId,
            isPublished: true
        }).sort({ order: 1 });

        res.json(lessons);

    } catch (error) {
        res.status(500).json({
            message: "حدث خطأ أثناء جلب المحاضرات"
        });
    }
});

// عرض محاضرة واحدة
router.get("/:id", async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({
                message: "رقم المحاضرة غير صحيح"
            });
        }

        const lesson = await Lesson.findOne({
            _id: req.params.id,
            isPublished: true
        });

        if (!lesson) {
            return res.status(404).json({
                message: "المحاضرة غير موجودة"
            });
        }

        res.json(lesson);

    } catch (error) {
        res.status(500).json({
            message: "حدث خطأ أثناء جلب المحاضرة"
        });
    }
});

// إضافة محاضرة
router.post("/", auth, adminOnly, async (req, res) => {
    try {
        const {
            title,
            description,
            course,
            videoUrl,
            duration,
            order,
            attachments,
            isPublished
        } = req.body;

        if (!title || !course || !videoUrl) {
            return res.status(400).json({
                message: "اسم المحاضرة والكورس ورابط الفيديو مطلوبون"
            });
        }

        if (!mongoose.isValidObjectId(course)) {
            return res.status(400).json({
                message: "رقم الكورس غير صحيح"
            });
        }

        const existingCourse = await Course.findById(course);

        if (!existingCourse) {
            return res.status(404).json({
                message: "الكورس غير موجود"
            });
        }

        const lesson = await Lesson.create({
            title,
            description,
            course,
            videoUrl,
            duration,
            order,
            attachments,
            isPublished: Boolean(isPublished)
        });

        res.status(201).json({
            message: "تم إضافة المحاضرة بنجاح",
            lesson
        });

    } catch (error) {
        res.status(500).json({
            message: "حدث خطأ أثناء إضافة المحاضرة"
        });
    }
});

// تعديل محاضرة
router.put("/:id", auth, adminOnly, async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({
                message: "رقم المحاضرة غير صحيح"
            });
        }

        const allowedFields = [
            "title",
            "description",
            "videoUrl",
            "duration",
            "order",
            "attachments",
            "isPublished"
        ];

        const updates = {};

        allowedFields.forEach(field => {
            if (req.body[field] !== undefined) {
                updates[field] = req.body[field];
            }
        });

        const lesson = await Lesson.findByIdAndUpdate(
            req.params.id,
            updates,
            {
                new: true,
                runValidators: true
            }
        );

        if (!lesson) {
            return res.status(404).json({
                message: "المحاضرة غير موجودة"
            });
        }

        res.json({
            message: "تم تعديل المحاضرة بنجاح",
            lesson
        });

    } catch (error) {
        res.status(500).json({
            message: "حدث خطأ أثناء تعديل المحاضرة"
        });
    }
});

// حذف محاضرة
router.delete("/:id", auth, adminOnly, async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({
                message: "رقم المحاضرة غير صحيح"
            });
        }

        const lesson = await Lesson.findByIdAndDelete(
            req.params.id
        );

        if (!lesson) {
            return res.status(404).json({
                message: "المحاضرة غير موجودة"
            });
        }

        res.json({
            message: "تم حذف المحاضرة بنجاح"
        });

    } catch (error) {
        res.status(500).json({
            message: "حدث خطأ أثناء حذف المحاضرة"
        });
    }
});

module.exports = router;
