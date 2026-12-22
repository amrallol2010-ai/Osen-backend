const express = require("express");
const mongoose = require("mongoose");

const Lesson = require("../models/Lesson");
const Course = require("../models/Course");
const Enrollment = require("../models/Enrollment");
const Notification = require("../models/Notification");

const auth = require("../middleware/auth");

const router = express.Router();

// التحقق من صلاحية المدير
const adminOnly = (req, res, next) => {
    if (!req.user || req.user.role !== "admin") {
        return res.status(403).json({
            message: "غير مسموح لك بتنفيذ هذه العملية"
        });
    }

    next();
};

// إشعار الطلاب المشتركين في الكورس
const notifyEnrolledStudents = async (lesson) => {
    const enrollments = await Enrollment.find({
        course: lesson.course,
        status: "approved"
    }).select("student");

    if (!enrollments.length) {
        return;
    }

    // إزالة التكرار في حالة وجود أكثر من طلب لنفس الطالب
    const studentIds = [
        ...new Set(
            enrollments.map(item => item.student.toString())
        )
    ];

    const notifications = studentIds.map(studentId => ({
        user: studentId,
        title: "محاضرة جديدة متاحة 🎓",
        message: `تمت إضافة محاضرة جديدة: ${lesson.title}`,
        type: "lesson",
        link: `watch.html?id=${lesson._id}`,
        isRead: false
    }));

    await Notification.insertMany(notifications);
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
        console.error("Get Lessons Error:", error);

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
        console.error("Get Lesson Error:", error);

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

        // إرسال إشعار إذا كانت المحاضرة منشورة
        if (lesson.isPublished) {
            try {
                await notifyEnrolledStudents(lesson);
            } catch (notificationError) {
                console.error(
                    "Lesson Notification Error:",
                    notificationError
                );
            }
        }

        res.status(201).json({
            message: "تم إضافة المحاضرة بنجاح",
            lesson
        });

    } catch (error) {
        console.error("Add Lesson Error:", error);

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

        // جلب المحاضرة قبل التعديل
        const oldLesson = await Lesson.findById(
            req.params.id
        );

        if (!oldLesson) {
            return res.status(404).json({
                message: "المحاضرة غير موجودة"
            });
        }

        const wasPublished = oldLesson.isPublished;

        const lesson = await Lesson.findByIdAndUpdate(
            req.params.id,
            updates,
            {
                new: true,
                runValidators: true
            }
        );

        // إرسال إشعار عند نشر المحاضرة لأول مرة
        if (!wasPublished && lesson.isPublished) {
            try {
                await notifyEnrolledStudents(lesson);
            } catch (notificationError) {
                console.error(
                    "Lesson Notification Error:",
                    notificationError
                );
            }
        }

        res.json({
            message: "تم تعديل المحاضرة بنجاح",
            lesson
        });

    } catch (error) {
        console.error("Update Lesson Error:", error);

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
        console.error("Delete Lesson Error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء حذف المحاضرة"
        });
    }
});

module.exports = router;
