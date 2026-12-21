const express = require("express");
const mongoose = require("mongoose");

const Enrollment = require("../models/Enrollment");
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

// الطالب يطلب الاشتراك في كورس
router.post("/", auth, async (req, res) => {
    try {
        const { course } = req.body;

        if (!course || !mongoose.isValidObjectId(course)) {
            return res.status(400).json({
                message: "رقم الكورس غير صحيح"
            });
        }

        const existingCourse = await Course.findById(course);

        if (!existingCourse || !existingCourse.isPublished) {
            return res.status(404).json({
                message: "الكورس غير موجود أو غير متاح"
            });
        }

        // التحقق من وجود اشتراك سابق
        const existingEnrollment = await Enrollment.findOne({
            student: req.user.id,
            course
        });

        if (existingEnrollment) {

            // الاشتراك معتمد بالفعل
            if (existingEnrollment.status === "approved") {
                return res.status(409).json({
                    message: "أنت مشترك بالفعل في هذا الكورس",
                    status: "approved"
                });
            }

            // يوجد طلب قيد المراجعة
            if (existingEnrollment.status === "pending") {
                return res.status(409).json({
                    message: "طلب اشتراكك قيد المراجعة",
                    status: "pending"
                });
            }

            // إعادة تفعيل الطلب إذا كان مرفوضًا
            if (existingEnrollment.status === "rejected") {

                existingEnrollment.status =
                    existingCourse.isFree || Number(existingCourse.price) === 0
                        ? "approved"
                        : "pending";

                existingEnrollment.paymentMethod = "";
                existingEnrollment.paymentProof = "";
                existingEnrollment.updatedAt = new Date();

                await existingEnrollment.save();

                return res.json({
                    message: existingEnrollment.status === "approved"
                        ? "تم الاشتراك في الكورس بنجاح"
                        : "تم إرسال طلب الاشتراك بنجاح",
                    status: existingEnrollment.status,
                    enrollment: existingEnrollment
                });
            }
        }

        // تحديد حالة الاشتراك حسب سعر الكورس
        const isFree =
            existingCourse.isFree ||
            Number(existingCourse.price) === 0;

        const enrollment = await Enrollment.create({
            student: req.user.id,
            course,
            status: isFree ? "approved" : "pending"
        });

        res.status(201).json({
            message: isFree
                ? "تم الاشتراك في الكورس بنجاح"
                : "تم إرسال طلب الاشتراك بنجاح",
            status: enrollment.status,
            enrollment
        });

    } catch (error) {
        console.error("Enrollment Error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء الاشتراك في الكورس"
        });
    }
});

// الطالب يعرض اشتراكاته
router.get("/my", auth, async (req, res) => {
    try {
        const enrollments = await Enrollment.find({
            student: req.user.id
        }).populate("course");

        res.json(enrollments);

    } catch (error) {
        console.error("My Enrollments Error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء جلب الاشتراكات"
        });
    }
});

// المدير يعرض جميع طلبات الاشتراك
router.get("/admin/all", auth, adminOnly, async (req, res) => {
    try {
        const enrollments = await Enrollment.find()
            .populate("student", "name email phone")
            .populate("course", "title grade price");

        res.json(enrollments);

    } catch (error) {
        console.error("Admin Enrollments Error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء جلب الطلبات"
        });
    }
});

// المدير يوافق أو يرفض طلب الاشتراك
router.patch("/:id/status", auth, adminOnly, async (req, res) => {
    try {
        const { status } = req.body;

        if (!["approved", "rejected"].includes(status)) {
            return res.status(400).json({
                message: "حالة الاشتراك غير صحيحة"
            });
        }

        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({
                message: "رقم الطلب غير صحيح"
            });
        }

        const enrollment = await Enrollment.findByIdAndUpdate(
            req.params.id,
            {
                status,
                updatedAt: new Date()
            },
            {
                new: true,
                runValidators: true
            }
        );

        if (!enrollment) {
            return res.status(404).json({
                message: "طلب الاشتراك غير موجود"
            });
        }

        res.json({
            message: status === "approved"
                ? "تمت الموافقة على الاشتراك"
                : "تم رفض الاشتراك",
            enrollment
        });

    } catch (error) {
        console.error("Update Enrollment Error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء تحديث الاشتراك"
        });
    }
});

module.exports = router;
