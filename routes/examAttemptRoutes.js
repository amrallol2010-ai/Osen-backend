const express = require("express");
const mongoose = require("mongoose");

const ExamAttempt = require("../models/ExamAttempt");
const Exam = require("../models/Exam");
const Question = require("../models/Question");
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

// عرض جميع محاولات الامتحانات للمدير
router.get("/admin/all", auth, adminOnly, async (req, res) => {
    try {
        const attempts = await ExamAttempt.find()
            .populate("student", "name email")
            .populate("exam", "title course")
            .sort({ submittedAt: -1 });

        res.json({ attempts });

    } catch (error) {
        console.error("Get All Attempts Error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء جلب محاولات الطلاب"
        });
    }
});

// عرض المحاولات الخاصة بامتحان معين
router.get("/admin/exam/:examId", auth, adminOnly, async (req, res) => {
    try {
        const { examId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(examId)) {
            return res.status(400).json({
                message: "معرف الامتحان غير صحيح"
            });
        }

        const attempts = await ExamAttempt.find({
            exam: examId
        })
            .populate("student", "name email")
            .populate("exam", "title")
            .sort({ submittedAt: -1 });

        res.json({ attempts });

    } catch (error) {
        console.error("Get Exam Attempts Error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء جلب محاولات الامتحان"
        });
    }
});

// عرض تفاصيل محاولة طالب للمدير
router.get("/admin/:id", auth, adminOnly, async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                message: "معرف المحاولة غير صحيح"
            });
        }

        const attempt = await ExamAttempt.findById(id)
            .populate("student", "name email")
            .populate("exam", "title course")
            .populate({
                path: "answers.question",
                select: "questionText type options modelAnswer marks"
            });

        if (!attempt) {
            return res.status(404).json({
                message: "المحاولة غير موجودة"
            });
        }

        res.json({ attempt });

    } catch (error) {
        console.error("Get Attempt Details Error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء جلب تفاصيل المحاولة"
        });
    }
});

// تصحيح الأسئلة المقالية واعتماد النتيجة
router.patch("/:id/grade", auth, adminOnly, async (req, res) => {
    try {
        const { id } = req.params;
        const { answers } = req.body;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                message: "معرف المحاولة غير صحيح"
            });
        }

        if (!Array.isArray(answers) || answers.length === 0) {
            return res.status(400).json({
                message: "درجات الأسئلة المقالية مطلوبة"
            });
        }

        const attempt = await ExamAttempt.findById(id);

        if (!attempt) {
            return res.status(404).json({
                message: "المحاولة غير موجودة"
            });
        }

        if (attempt.status === "graded") {
            return res.status(400).json({
                message: "تم تصحيح هذه المحاولة واعتماد نتيجتها بالفعل"
            });
        }

        // جلب إجابات الأسئلة المقالية فقط
        const essayAnswers = attempt.answers.filter(
            answer => answer.type === "essay"
        );

        if (answers.length !== essayAnswers.length) {
            return res.status(400).json({
                message: "يجب إرسال درجة كل سؤال مقالي"
            });
        }

        // تجميع الدرجات باستخدام معرف السؤال بدل معرف الإجابة
        const submittedGrades = new Map();

        for (const item of answers) {
            if (
                !item ||
                !mongoose.Types.ObjectId.isValid(item.questionId) ||
                submittedGrades.has(item.questionId.toString())
            ) {
                return res.status(400).json({
                    message: "بيانات إجابات التصحيح غير صحيحة أو مكررة"
                });
            }

            const grade = Number(item.marksAwarded);

            if (!Number.isFinite(grade) || grade < 0) {
                return res.status(400).json({
                    message: "درجة السؤال غير صحيحة"
                });
            }

            submittedGrades.set(
                item.questionId.toString(),
                grade
            );
        }

        let essayScore = 0;

        // التأكد من وجود درجة لكل سؤال مقالي وحفظها
        for (const answer of essayAnswers) {
            const questionId = answer.question.toString();

            if (!submittedGrades.has(questionId)) {
                return res.status(400).json({
                    message: "لم يتم إرسال درجة أحد الأسئلة المقالية"
                });
            }

            const question = await Question.findById(questionId);

            if (!question) {
                return res.status(404).json({
                    message: "أحد أسئلة الامتحان غير موجود"
                });
            }

            const grade = submittedGrades.get(questionId);
            const maxMarks = Number(question.marks);

            if (!Number.isFinite(maxMarks) || maxMarks < 0) {
                return res.status(400).json({
                    message: "الدرجة القصوى لأحد الأسئلة غير صحيحة"
                });
            }

            if (grade > maxMarks) {
                return res.status(400).json({
                    message: `درجة السؤال لا يمكن أن تتجاوز ${maxMarks}`
                });
            }

            // اسم الحقل الصحيح في ExamAttempt Schema هو awardedMarks
            answer.awardedMarks = grade;
            answer.isCorrect = grade === maxMarks;
            answer.isGraded = true;

            essayScore += grade;
        }

        // اعتماد النتيجة النهائية
        attempt.totalScore = attempt.autoScore + essayScore;
        attempt.status = "graded";
        attempt.gradedAt = new Date();

        await attempt.save();

        // إرسال إشعار بالنتيجة النهائية
        try {
            const exam = await Exam.findById(attempt.exam);

            await Notification.create({
                user: attempt.student,
                title: "ظهرت نتيجة امتحانك 🎉",
                message: `تم تصحيح امتحان ${exam ? exam.title : ""}. حصلت على ${attempt.totalScore} من ${attempt.maxScore} درجة.`,
                type: "result",
                link: "dashboard.html",
                isRead: false
            });

        } catch (notificationError) {
            console.error(
                "Grading Notification Error:",
                notificationError
            );
        }

        res.json({
            message: "تم تصحيح الامتحان واعتماد النتيجة بنجاح",
            attempt: {
                _id: attempt._id,
                autoScore: attempt.autoScore,
                totalScore: attempt.totalScore,
                maxScore: attempt.maxScore,
                status: attempt.status,
                gradedAt: attempt.gradedAt
            }
        });

    } catch (error) {
        console.error("Grade Attempt Error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء تصحيح الامتحان"
        });
    }
});

// عرض نتائج الطالب
router.get("/my", auth, async (req, res) => {
    try {
        const studentId = req.user.id || req.user._id;

        const attempts = await ExamAttempt.find({
            student: studentId
        })
            .populate("exam", "title course")
            .sort({ submittedAt: -1 });

        res.json({ attempts });

    } catch (error) {
        console.error("Get My Attempts Error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء جلب نتائجك"
        });
    }
});

module.exports = router;
