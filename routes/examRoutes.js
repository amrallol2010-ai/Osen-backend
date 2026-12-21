const express = require("express");
const mongoose = require("mongoose");

const Exam = require("../models/Exam");
const Question = require("../models/Question");
const Course = require("../models/Course");

const auth = require("../middleware/auth");

const router = express.Router();

const adminOnly = (req, res, next) => {
    if (!req.user || req.user.role !== "admin") {
        return res.status(403).json({
            message: "غير مسموح لك بتنفيذ هذه العملية"
        });
    }

    next();
};

// إنشاء اختبار
router.post("/", auth, adminOnly, async (req, res) => {
    try {
        const {
            title,
            description,
            course,
            duration,
            passingMarks
        } = req.body;

        if (!title || !mongoose.Types.ObjectId.isValid(course)) {
            return res.status(400).json({
                message: "عنوان الاختبار والكورس مطلوبان"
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
            description,
            course,
            duration,
            passingMarks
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
        if (!mongoose.Types.ObjectId.isValid(req.params.courseId)) {
            return res.status(400).json({
                message: "معرف الكورس غير صحيح"
            });
        }

        const exams = await Exam.find({
            course: req.params.courseId,
            isPublished: true
        }).select("-__v");

        res.json(exams);

    } catch (error) {
        console.error("Get Exams Error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء جلب الاختبارات"
        });
    }
});

// عرض اختبار منشور للطالب دون الإجابات الصحيحة أو النموذجية
router.get("/:id", auth, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({
                message: "معرف الاختبار غير صحيح"
            });
        }

        const exam = await Exam.findOne({
            _id: req.params.id,
            isPublished: true
        }).populate({
            path: "questions",
            select: "questionText type options marks"
        });

        if (!exam) {
            return res.status(404).json({
                message: "الاختبار غير موجود أو غير منشور"
            });
        }

        res.json(exam);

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
        const {
            questionText,
            type = "multiple_choice",
            options,
            correctAnswer,
            modelAnswer,
            marks
        } = req.body;

        // التحقق من صحة البيانات الأساسية
        if (
            !mongoose.Types.ObjectId.isValid(req.params.id) ||
            typeof questionText !== "string" ||
            !questionText.trim() ||
            !["multiple_choice", "essay"].includes(type) ||
            (marks !== undefined &&
                (!Number.isFinite(marks) || marks <= 0))
        ) {
            return res.status(400).json({
                message: "بيانات السؤال غير صحيحة"
            });
        }

        // التحقق من السؤال الاختياري
        if (type === "multiple_choice") {
            if (
                !Array.isArray(options) ||
                options.length !== 4 ||
                options.some(option =>
                    typeof option !== "string" || !option.trim()
                ) ||
                !Number.isInteger(correctAnswer) ||
                correctAnswer < 0 ||
                correctAnswer > 3
            ) {
                return res.status(400).json({
                    message: "السؤال الاختياري يحتاج إلى أربعة اختيارات وتحديد الإجابة الصحيحة"
                });
            }
        }

        // التحقق من السؤال المقالي
        if (type === "essay") {
            if (
                (modelAnswer !== undefined &&
                    typeof modelAnswer !== "string") ||
                (options !== undefined &&
                    !Array.isArray(options))
            ) {
                return res.status(400).json({
                    message: "بيانات السؤال المقالي غير صحيحة"
                });
            }
        }

        const exam = await Exam.findById(req.params.id);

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

        const questionData = {
            exam: exam._id,
            questionText: questionText.trim(),
            type,
            marks: marks || 1
        };

        if (type === "multiple_choice") {
            questionData.options = options.map(option => option.trim());
            questionData.correctAnswer = correctAnswer;
        } else {
            questionData.options = [];
            questionData.modelAnswer = modelAnswer
                ? modelAnswer.trim()
                : "";
        }

        const question = await Question.create(questionData);

        exam.questions.push(question._id);
        exam.totalMarks += question.marks;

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
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({
                message: "معرف الاختبار غير صحيح"
            });
        }

        const exam = await Exam.findById(req.params.id);

        if (!exam) {
            return res.status(404).json({
                message: "الاختبار غير موجود"
            });
        }

        if (exam.questions.length === 0 || exam.totalMarks <= 0) {
            return res.status(400).json({
                message: "أضف سؤالًا واحدًا على الأقل قبل نشر الاختبار"
            });
        }

        if (exam.passingMarks > exam.totalMarks) {
            return res.status(400).json({
                message: "درجة النجاح لا يمكن أن تتجاوز الدرجة النهائية"
            });
        }

        exam.isPublished = true;

        await exam.save();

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

module.exports = router;
