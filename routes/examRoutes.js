const express = require("express");
const mongoose = require("mongoose");

const Exam = require("../models/Exam");
const Question = require("../models/Question");
const Course = require("../models/Course");
const ExamAttempt = require("../models/ExamAttempt");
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

// إرسال إشعار للطلاب المشتركين في الكورس
const notifyEnrolledStudents = async (exam) => {
    const enrollments = await Enrollment.find({
        course: exam.course,
        status: "approved"
    }).select("student");

    if (!enrollments.length) {
        return;
    }

    const studentIds = [
        ...new Set(
            enrollments.map(item => item.student.toString())
        )
    ];

    const notifications = studentIds.map(studentId => ({
        user: studentId,
        title: "امتحان جديد متاح 📝",
        message: `تم نشر امتحان جديد: ${exam.title}. يمكنك الدخول وحل الامتحان الآن.`,
        type: "exam",
        link: `exams.html?course=${exam.course}`,
        isRead: false
    }));

    await Notification.insertMany(notifications);
};

// إنشاء اختبار جديد
router.post("/", auth, adminOnly, async (req, res) => {
    try {
        const {
            title,
            description,
            course,
            duration,
            passingMarks
        } = req.body;

        if (!title || !course) {
            return res.status(400).json({
                message: "عنوان الاختبار والكورس مطلوبان"
            });
        }

        if (!mongoose.Types.ObjectId.isValid(course)) {
            return res.status(400).json({
                message: "معرف الكورس غير صحيح"
            });
        }

        const existingCourse = await Course.findById(course);

        if (!existingCourse) {
            return res.status(404).json({
                message: "الكورس غير موجود"
            });
        }

        const exam = await Exam.create({
            title,
            description: description || "",
            course,
            duration: duration || 30,
            passingMarks: passingMarks || 0
        });

        res.status(201).json({
            message: "تم إنشاء الاختبار بنجاح",
            exam
        });

    } catch (error) {
        console.error("Create Exam Error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء إنشاء الاختبار"
        });
    }
});

// عرض اختبارات كورس معين
router.get("/course/:courseId", async (req, res) => {
    try {
        const { courseId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(courseId)) {
            return res.status(400).json({
                message: "معرف الكورس غير صحيح"
            });
        }

        const exams = await Exam.find({
            course: courseId,
            isPublished: true
        }).select("-questions");

        res.json({ exams });

    } catch (error) {
        console.error("Get Course Exams Error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء جلب الاختبارات"
        });
    }
});

// عرض اختبار معين بدون كشف الإجابات الصحيحة
router.get("/:id", async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                message: "معرف الاختبار غير صحيح"
            });
        }

        const exam = await Exam.findOne({
            _id: id,
            isPublished: true
        }).populate({
            path: "questions",
            select: "questionText type options marks"
        });

        if (!exam) {
            return res.status(404).json({
                message: "الاختبار غير موجود"
            });
        }

        res.json({ exam });

    } catch (error) {
        console.error("Get Exam Error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء جلب الاختبار"
        });
    }
});

// إضافة سؤال للاختبار
router.post("/:id/questions", auth, adminOnly, async (req, res) => {
    try {
        const { id } = req.params;

        const {
            questionText,
            type,
            options,
            correctAnswer,
            modelAnswer,
            marks
        } = req.body;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                message: "معرف الاختبار غير صحيح"
            });
        }

        const exam = await Exam.findById(id);

        if (!exam) {
            return res.status(404).json({
                message: "الاختبار غير موجود"
            });
        }

        if (exam.isPublished) {
            return res.status(400).json({
                message: "لا يمكن تعديل اختبار منشور"
            });
        }

        if (!questionText || !questionText.trim()) {
            return res.status(400).json({
                message: "نص السؤال مطلوب"
            });
        }

        const questionType = type || "multiple_choice";

        if (!["multiple_choice", "essay"].includes(questionType)) {
            return res.status(400).json({
                message: "نوع السؤال غير صحيح"
            });
        }

        const questionMarks = Number(marks || 1);

        if (
            !Number.isInteger(questionMarks) ||
            questionMarks < 1
        ) {
            return res.status(400).json({
                message: "درجة السؤال يجب أن تكون رقمًا صحيحًا أكبر من صفر"
            });
        }

        let questionData = {
            exam: exam._id,
            questionText: questionText.trim(),
            type: questionType,
            marks: questionMarks
        };

        if (questionType === "multiple_choice") {
            if (
                !Array.isArray(options) ||
                options.length !== 4 ||
                options.some(option =>
                    typeof option !== "string" ||
                    !option.trim()
                )
            ) {
                return res.status(400).json({
                    message: "يجب إدخال أربعة اختيارات غير فارغة"
                });
            }

            const answer = Number(correctAnswer);

            if (
                !Number.isInteger(answer) ||
                answer < 0 ||
                answer > 3
            ) {
                return res.status(400).json({
                    message: "يجب تحديد الإجابة الصحيحة"
                });
            }

            questionData.options = options.map(option =>
                option.trim()
            );

            questionData.correctAnswer = answer;
            questionData.modelAnswer = "";

        } else {
            questionData.options = [];
            questionData.modelAnswer =
                typeof modelAnswer === "string"
                    ? modelAnswer.trim()
                    : "";
        }

        const question = await Question.create(questionData);

        exam.questions.push(question._id);

        exam.totalMarks = exam.questions.length === 1
            ? questionMarks
            : exam.totalMarks + questionMarks;

        await exam.save();

        res.status(201).json({
            message: "تمت إضافة السؤال بنجاح",
            question: {
                _id: question._id,
                questionText: question.questionText,
                type: question.type,
                options: question.options,
                marks: question.marks
            },
            totalMarks: exam.totalMarks
        });

    } catch (error) {
        console.error("Add Question Error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء إضافة السؤال"
        });
    }
});

// نشر الاختبار
router.patch("/:id/publish", auth, adminOnly, async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                message: "معرف الاختبار غير صحيح"
            });
        }

        const exam = await Exam.findById(id);

        if (!exam) {
            return res.status(404).json({
                message: "الاختبار غير موجود"
            });
        }

        if (!exam.questions || exam.questions.length === 0) {
            return res.status(400).json({
                message: "لا يمكن نشر اختبار بدون أسئلة"
            });
        }

        if (exam.isPublished) {
            return res.status(400).json({
                message: "الاختبار منشور بالفعل"
            });
        }

        exam.isPublished = true;

        await exam.save();

        try {
            await notifyEnrolledStudents(exam);
        } catch (notificationError) {
            console.error(
                "Exam Notification Error:",
                notificationError
            );
        }

        res.json({
            message: "تم نشر الاختبار بنجاح",
            exam
        });

    } catch (error) {
        console.error("Publish Exam Error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء نشر الاختبار"
        });
    }
});

// إرسال إجابات الطالب وحفظ المحاولة وإرجاع المراجعة
router.post("/:id/submit", auth, async (req, res) => {
    try {
        const { id } = req.params;
        const { answers } = req.body;

        const studentId = req.user.id || req.user._id;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                message: "معرف الاختبار غير صحيح"
            });
        }

        if (
            !studentId ||
            !mongoose.Types.ObjectId.isValid(studentId)
        ) {
            return res.status(401).json({
                message: "تعذر تحديد حساب الطالب"
            });
        }

        if (!Array.isArray(answers)) {
            return res.status(400).json({
                message: "الإجابات غير صحيحة"
            });
        }

        const exam = await Exam.findOne({
            _id: id,
            isPublished: true
        }).populate("questions");

        if (!exam) {
            return res.status(404).json({
                message: "الاختبار غير موجود أو غير منشور"
            });
        }

        // تجهيز الأسئلة للتحقق من الإجابات
        const questionMap = new Map();

        for (const question of exam.questions) {
            questionMap.set(
                question._id.toString(),
                question
            );
        }

        const submittedIds = new Set();

        for (const answer of answers) {
            if (
                !answer ||
                !mongoose.Types.ObjectId.isValid(answer.questionId)
            ) {
                return res.status(400).json({
                    message: "يوجد معرف سؤال غير صحيح"
                });
            }

            const questionId = answer.questionId.toString();

            if (
                !questionMap.has(questionId) ||
                submittedIds.has(questionId)
            ) {
                return res.status(400).json({
                    message: "يوجد سؤال غير تابع للاختبار أو مكرر"
                });
            }

            submittedIds.add(questionId);
        }

        // تجهيز الإجابات والدرجات
        let autoScore = 0;
        let maxScore = 0;
        let essayCount = 0;

        const savedAnswers = [];
        const reviewAnswers = [];

        for (const question of exam.questions) {
            maxScore += question.marks;

            const submittedAnswer = answers.find(
                answer =>
                    answer.questionId.toString() ===
                    question._id.toString()
            );

            if (question.type === "multiple_choice") {
                let selectedOption = null;

                if (
                    submittedAnswer &&
                    submittedAnswer.selectedOption !== null &&
                    submittedAnswer.selectedOption !== undefined &&
                    submittedAnswer.selectedOption !== ""
                ) {
                    selectedOption = Number(
                        submittedAnswer.selectedOption
                    );

                    if (
                        !Number.isInteger(selectedOption) ||
                        selectedOption < 0 ||
                        selectedOption >= question.options.length
                    ) {
                        return res.status(400).json({
                            message: "إحدى الإجابات المختارة غير صحيحة"
                        });
                    }
                }

                const isCorrect =
                    selectedOption !== null &&
                    selectedOption === question.correctAnswer;

                const marksAwarded = isCorrect
                    ? question.marks
                    : 0;

                autoScore += marksAwarded;

                savedAnswers.push({
                    question: question._id,
                    selectedOption,
                    textAnswer: "",
                    isCorrect,
                    marksAwarded,
                    isGraded: true
                });

                // بيانات المراجعة بعد التسليم فقط
                reviewAnswers.push({
                    questionId: question._id,
                    questionText: question.questionText,
                    type: "multiple_choice",
                    options: question.options,
                    selectedOption,
                    correctAnswer: question.correctAnswer,
                    isCorrect,
                    marks: question.marks,
                    marksAwarded,
                    status: isCorrect ? "correct" : "wrong"
                });

            } else if (question.type === "essay") {
                essayCount++;

                const textAnswer =
                    submittedAnswer &&
                    typeof submittedAnswer.textAnswer === "string"
                        ? submittedAnswer.textAnswer.trim()
                        : "";

                savedAnswers.push({
                    question: question._id,
                    selectedOption: null,
                    textAnswer,
                    isCorrect: false,
                    marksAwarded: 0,
                    isGraded: false
                });

                reviewAnswers.push({
                    questionId: question._id,
                    questionText: question.questionText,
                    type: "essay",
                    textAnswer,
                    marks: question.marks,
                    marksAwarded: 0,
                    status: "pending_review",
                    message: "في انتظار التصحيح"
                });
            }
        }

        // إنشاء محاولة جديدة دون حذف أو استبدال المحاولات السابقة
        const attempt = await ExamAttempt.create({
            exam: exam._id,
            student: studentId,
            answers: savedAnswers,
            autoScore,
            totalScore: autoScore,
            maxScore,
            essayCount,
            status: essayCount > 0
                ? "pending_review"
                : "graded",
            submittedAt: new Date(),
            gradedAt: essayCount === 0
                ? new Date()
                : null
        });

        // إشعار الطالب إذا لم توجد أسئلة مقالية
        if (essayCount === 0) {
            try {
                await Notification.create({
                    user: studentId,
                    title: "ظهرت نتيجة امتحانك 🎉",
                    message: `تم تصحيح امتحان ${exam.title}. حصلت على ${autoScore} من ${maxScore} درجة.`,
                    type: "result",
                    link: "dashboard.html",
                    isRead: false
                });
            } catch (notificationError) {
                console.error(
                    "Exam Result Notification Error:",
                    notificationError
                );
            }
        }

        // إرسال النتيجة والمراجعة للطالب
        res.status(201).json({
            message: essayCount > 0
                ? "تم إرسال الاختبار، وفي انتظار تصحيح الأسئلة المقالية"
                : "تم إرسال الاختبار وتصحيحه بنجاح",

            attempt: {
                _id: attempt._id,
                autoScore: attempt.autoScore,
                totalScore: attempt.totalScore,
                maxScore: attempt.maxScore,
                essayCount: attempt.essayCount,
                status: attempt.status,
                submittedAt: attempt.submittedAt
            },

            review: {
                examTitle: exam.title,
                answers: reviewAnswers,
                autoScore,
                totalScore: autoScore,
                maxScore,
                essayCount,
                status: attempt.status
            }
        });

    } catch (error) {
        console.error("Submit Exam Error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء إرسال الإجابات"
        });
    }
});

module.exports = router;
