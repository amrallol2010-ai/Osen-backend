const express = require("express");
const mongoose = require("mongoose");

const Enrollment = require("../models/Enrollment");
const Course = require("../models/Course");
const Exam = require("../models/Exam");
const ExamAttempt = require("../models/ExamAttempt");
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


// الطالب يطلب الاشتراك في كورس مجاني فقط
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

        const isFree =
            existingCourse.isFree ||
            Number(existingCourse.price) === 0;

        if (!isFree) {
            return res.status(400).json({
                message: "هذا الكورس مدفوع، يرجى استخدام صفحة الدفع"
            });
        }

        const existingEnrollment = await Enrollment.findOne({
            student: req.user.id,
            course
        });

        if (existingEnrollment) {
            if (existingEnrollment.status === "approved") {
                return res.status(409).json({
                    message: "أنت مشترك بالفعل في هذا الكورس",
                    status: "approved"
                });
            }

            if (existingEnrollment.status === "pending") {
                return res.status(409).json({
                    message: "طلب اشتراكك قيد المراجعة",
                    status: "pending"
                });
            }

            existingEnrollment.status = "approved";
            existingEnrollment.paymentMethod = "";
            existingEnrollment.senderPhone = "";
            existingEnrollment.transactionReference = "";
            existingEnrollment.paymentProof = "";
            existingEnrollment.updatedAt = new Date();

            await existingEnrollment.save();

            return res.json({
                message: "تم الاشتراك في الكورس بنجاح",
                status: "approved",
                enrollment: existingEnrollment
            });
        }

        const enrollment = await Enrollment.create({
            student: req.user.id,
            course,
            status: "approved"
        });

        res.status(201).json({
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


// الطالب يرسل طلب دفع لكورس مدفوع
router.post("/payment-request", auth, async (req, res) => {
    try {
        const {
            course,
            paymentMethod,
            senderPhone,
            paymentProof
        } = req.body;

        if (!course || !mongoose.isValidObjectId(course)) {
            return res.status(400).json({
                message: "رقم الكورس غير صحيح"
            });
        }

        const allowedMethods = [
            "vodafone_cash",
            "etisalat_cash",
            "orange_cash",
            "instapay"
        ];

        if (!allowedMethods.includes(paymentMethod)) {
            return res.status(400).json({
                message: "وسيلة الدفع غير صحيحة"
            });
        }

        if (
            !senderPhone ||
            typeof senderPhone !== "string" ||
            !/^01[0125][0-9]{8}$/.test(senderPhone.trim())
        ) {
            return res.status(400).json({
                message: "يرجى إدخال رقم هاتف مصري صحيح"
            });
        }

        if (
            !paymentProof ||
            typeof paymentProof !== "string" ||
            !/^https:\/\/res\.cloudinary\.com\//i.test(paymentProof)
        ) {
            return res.status(400).json({
                message: "يرجى رفع صورة إيصال دفع صحيحة"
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

        if (isFree) {
            return res.status(400).json({
                message: "هذا الكورس مجاني، يمكنك الاشتراك فيه مباشرة"
            });
        }

        let enrollment = await Enrollment.findOne({
            student: req.user.id,
            course
        });

        if (enrollment && enrollment.status === "approved") {
            return res.status(409).json({
                message: "أنت مشترك بالفعل في هذا الكورس",
                status: "approved"
            });
        }

        if (!enrollment) {
            enrollment = new Enrollment({
                student: req.user.id,
                course
            });
        }

        enrollment.status = "pending";
        enrollment.paymentMethod = paymentMethod;
        enrollment.senderPhone = senderPhone.trim();
        enrollment.paymentProof = paymentProof;
        enrollment.updatedAt = new Date();

        await enrollment.save();

        res.status(201).json({
            message: "تم إرسال طلب الدفع بنجاح، انتظر مراجعة الإدارة",
            status: "pending",
            enrollment
        });

    } catch (error) {
        console.error("Payment Request Error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء إرسال طلب الدفع"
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


// المدير يعرض بيانات الطلاب ودرجاتهم في كورس معين
router.get(
    "/admin/course/:courseId/details",
    auth,
    adminOnly,
    async (req, res) => {
        try {
            const { courseId } = req.params;

            // التأكد من صحة معرف الكورس
            if (!mongoose.isValidObjectId(courseId)) {
                return res.status(400).json({
                    message: "معرف الكورس غير صحيح"
                });
            }

            // جلب الكورس
            const course = await Course.findById(courseId)
                .select("title grade price isFree isPublished");

            if (!course) {
                return res.status(404).json({
                    message: "الكورس غير موجود"
                });
            }

            // جلب الاشتراكات المعتمدة فقط
            const enrollments = await Enrollment.find({
                course: courseId,
                status: "approved"
            })
                .populate(
                    "student",
                    "name email phone grade createdAt"
                )
                .sort({ createdAt: -1 });

            // استبعاد الاشتراكات التي لا يوجد لها طالب
            const validEnrollments = enrollments.filter(
                enrollment => enrollment.student
            );

            // استخراج معرفات الطلاب
            const studentIds = validEnrollments.map(
                enrollment => enrollment.student._id
            );

            // جلب امتحانات هذا الكورس فقط
            const exams = await Exam.find({
                course: courseId
            }).select("title totalMarks passingMarks");

            const examIds = exams.map(exam => exam._id);

            // جلب محاولات الطلاب في امتحانات هذا الكورس فقط
            let attempts = [];

            if (studentIds.length > 0 && examIds.length > 0) {
                attempts = await ExamAttempt.find({
                    student: { $in: studentIds },
                    exam: { $in: examIds }
                })
                    .select(
                        "student exam autoScore totalScore maxScore status submittedAt gradedAt createdAt"
                    )
                    .populate("exam", "title totalMarks passingMarks")
                    .sort({ submittedAt: -1 });
            }

            // تجميع المحاولات حسب الطالب
            const students = validEnrollments.map(enrollment => {
                const student = enrollment.student;

                const studentAttempts = attempts
                    .filter(attempt =>
                        attempt.student.toString() ===
                        student._id.toString()
                    )
                    .map(attempt => ({
                        _id: attempt._id,
                        exam: attempt.exam,
                        autoScore: attempt.autoScore,
                        totalScore: attempt.totalScore,
                        maxScore: attempt.maxScore,
                        status: attempt.status,
                        submittedAt: attempt.submittedAt,
                        gradedAt: attempt.gradedAt
                    }));

                return {
                    enrollmentId: enrollment._id,
                    enrolledAt: enrollment.createdAt,

                    student: {
                        _id: student._id,
                        name: student.name,
                        email: student.email,
                        phone: student.phone,
                        grade: student.grade,
                        createdAt: student.createdAt
                    },

                    attempts: studentAttempts
                };
            });

            res.json({
                course: {
                    _id: course._id,
                    title: course.title,
                    grade: course.grade,
                    price: course.price,
                    isFree: course.isFree,
                    isPublished: course.isPublished
                },

                studentsCount: students.length,

                examsCount: exams.length,

                students,

                exams
            });

        } catch (error) {
            console.error(
                "Get Course Details Error:",
                error
            );

            res.status(500).json({
                message: "حدث خطأ أثناء جلب بيانات الكورس"
            });
        }
    }
);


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

        const enrollment = await Enrollment.findById(
            req.params.id
        ).populate("course", "title");

        if (!enrollment) {
            return res.status(404).json({
                message: "طلب الاشتراك غير موجود"
            });
        }

        const oldStatus = enrollment.status;

        enrollment.status = status;
        enrollment.updatedAt = new Date();

        await enrollment.save();

        // إنشاء إشعار عند تغيير حالة الطلب
        if (oldStatus !== status) {
            const courseName = enrollment.course?.title || "الكورس";

            await Notification.create({
                user: enrollment.student,

                title: status === "approved"
                    ? "تم قبول اشتراكك 🎉"
                    : "تم رفض طلب الاشتراك",

                message: status === "approved"
                    ? `تمت الموافقة على اشتراكك في كورس ${courseName}. يمكنك الآن بدء التعلم.`
                    : `نأسف، تم رفض طلب اشتراكك في كورس ${courseName}. يمكنك التواصل مع الإدارة لمعرفة التفاصيل.`,

                type: "enrollment",

                link: "dashboard.html",

                isRead: false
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
