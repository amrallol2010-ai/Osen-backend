const express = require("express");
const mongoose = require("mongoose");

const Course = require("../models/Course");
const User = require("../models/User");
const Notification = require("../models/Notification");
const cloudinary = require("../config/cloudinary");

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

// التحقق من ملفات PDF
const validatePdfFiles = (files) => {
    if (!Array.isArray(files)) {
        return false;
    }

    return files.every(file => {
        if (
            !file ||
            typeof file.title !== "string" ||
            !file.title.trim() ||
            typeof file.url !== "string" ||
            typeof file.publicId !== "string"
        ) {
            return false;
        }

        try {
            const parsedUrl = new URL(file.url);

            return (
                parsedUrl.protocol === "https:" &&
                parsedUrl.hostname === "res.cloudinary.com" &&
                file.publicId.startsWith("osen-academy/pdfs/")
            );
        } catch (error) {
            return false;
        }
    });
};

// إنشاء إشعار لجميع الطلاب
const notifyAllStudents = async (course) => {
    const students = await User.find({
        role: "student"
    }).select("_id");

    if (!students.length) {
        return;
    }

    const notifications = students.map(student => ({
        user: student._id,
        title: "كورس جديد متاح الآن 🎉",
        message: `تم نشر كورس جديد: ${course.title}. يمكنك الدخول لمشاهدة تفاصيل الكورس.`,
        type: "course",
        link: `course-details.html?id=${course._id}`,
        isRead: false
    }));

    await Notification.insertMany(notifications);
};

// عرض جميع الكورسات المنشورة
router.get("/", async (req, res) => {
    try {
        const courses = await Course.find({
            isPublished: true
        }).sort({ createdAt: -1 });

        res.json(courses);

    } catch (error) {
        console.error("Get Courses Error:", error);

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
        console.error("Get Course Error:", error);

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

        if (course.isPublished) {
            try {
                await notifyAllStudents(course);
            } catch (notificationError) {
                console.error(
                    "Course Notification Error:",
                    notificationError
                );
            }
        }

        res.status(201).json({
            message: "تم إضافة الكورس بنجاح",
            course
        });

    } catch (error) {
        console.error("Add Course Error:", error);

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

        // تحديث ملفات PDF
        if (req.body.pdfFiles !== undefined) {
            if (!validatePdfFiles(req.body.pdfFiles)) {
                return res.status(400).json({
                    message: "بيانات ملفات PDF غير صحيحة"
                });
            }

            updates.pdfFiles = req.body.pdfFiles.map(file => ({
                title: file.title.trim(),
                url: file.url,
                publicId: file.publicId,
                uploadedAt: file.uploadedAt || new Date()
            }));
        }

        if (updates.isFree === true) {
            updates.price = 0;
        }

        const oldCourse = await Course.findById(req.params.id);

        if (!oldCourse) {
            return res.status(404).json({
                message: "الكورس غير موجود"
            });
        }

        const wasPublished = oldCourse.isPublished;

        const course = await Course.findByIdAndUpdate(
            req.params.id,
            updates,
            {
                new: true,
                runValidators: true
            }
        );

        if (!wasPublished && course.isPublished) {
            try {
                await notifyAllStudents(course);
            } catch (notificationError) {
                console.error(
                    "Course Notification Error:",
                    notificationError
                );
            }
        }

        res.json({
            message: "تم تعديل الكورس بنجاح",
            course
        });

    } catch (error) {
        console.error("Update Course Error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء تعديل الكورس"
        });
    }
});

// حذف ملف PDF - يدعم الملفات القديمة raw والملفات الجديدة image
router.delete(
    "/:id/pdf-files/remove",
    auth,
    adminOnly,
    async (req, res) => {
        try {
            const { publicId } = req.body;

            if (!mongoose.isValidObjectId(req.params.id)) {
                return res.status(400).json({
                    message: "رقم الكورس غير صحيح"
                });
            }

            if (
                typeof publicId !== "string" ||
                !publicId.startsWith("osen-academy/pdfs/")
            ) {
                return res.status(400).json({
                    message: "معرّف ملف PDF غير صحيح"
                });
            }

            const course = await Course.findById(req.params.id);

            if (!course) {
                return res.status(404).json({
                    message: "الكورس غير موجود"
                });
            }

            const pdfFile = course.pdfFiles.find(
                file => file.publicId === publicId
            );

            if (!pdfFile) {
                return res.status(404).json({
                    message: "الملف غير موجود داخل هذا الكورس"
                });
            }

            // الملفات الجديدة تُخزن كـ image، والقديمة كانت raw.
            let result = await cloudinary.uploader.destroy(
                publicId,
                {
                    resource_type: "image",
                    invalidate: true
                }
            );

            if (result.result === "not found") {
                result = await cloudinary.uploader.destroy(
                    publicId,
                    {
                        resource_type: "raw",
                        invalidate: true
                    }
                );
            }

            if (
                result.result !== "ok" &&
                result.result !== "not found"
            ) {
                throw new Error("تعذر حذف الملف من Cloudinary");
            }

            course.pdfFiles = course.pdfFiles.filter(
                file => file.publicId !== publicId
            );

            await course.save();

            res.json({
                message: "تم حذف ملف PDF بنجاح",
                course
            });

        } catch (error) {
            console.error("Delete PDF Error:", error);

            res.status(500).json({
                message: "حدث خطأ أثناء حذف ملف PDF"
            });
        }
    }
);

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
        console.error("Delete Course Error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء حذف الكورس"
        });
    }
});

module.exports = router;
