const express = require("express");
const mongoose = require("mongoose");

const Enrollment = require("../models/Enrollment");
const Course = require("../models/Course");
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

// الطالب يشترك في كورس مجاني
router.post("/", auth, async (req, res) => {
    try {
        const { course } = req.body;
        const studentId = req.user.id;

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

        const isFree =
            existingCourse.isFree ||
            Number(existingCourse.price) === 0;

        // الكورسات المدفوعة تحتاج إتمام الدفع أولًا
        if (!isFree) {
            return res.status(402).json({
                message: "هذا الكورس مدفوع. يجب إتمام الدفع أولًا."
            });
        }

        const existingEnrollment = await Enrollment.findOne({
            student: studentId,
            course
        });

        // الطالب مشترك بالفعل
        if (existingEnrollment?.status === "approved") {
            return res.status(409).json({
                message: "أنت مشترك بالفعل في هذا الكورس",
                status: "approved"
            });
        }

        // يوجد طلب اشتراك سابق قيد المراجعة
        if (existingEnrollment?.status === "pending") {
            return res.status(409).json({
                message: "لديك طلب اشتراك سابق في هذا الكورس",
                status: "pending"
            });
        }

        let enrollment;

        // إعادة تفعيل الطلب السابق إذا كان مرفوضًا
        if (existingEnrollment) {
            existingEnrollment.status = "approved";
            enrollment = await existingEnrollment.save();
        } else {
            enrollment = await Enrollment.create({
                student: studentId,
                course,
                status: "approved"
            });
        }

        return res.status(201).json({
            message: "تم الاشتراك في الكورس بنجاح",
            status: "approved",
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
            { status },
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
        res.status(500).json({
            message: "حدث خطأ أثناء تحديث الاشتراك"
        });
    }
});

module.exports = router;
