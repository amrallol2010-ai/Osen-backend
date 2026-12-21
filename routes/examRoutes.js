const express = require("express");
const mongoose = require("mongoose");

const Exam = require("../models/Exam");
const Question = require("../models/Question");
const Course = require("../models/Course");

const auth = require("../middleware/auth");

const router = express.Router();

const adminOnly = (req, res, next) => {
    if (req.user.role !== "admin") {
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
        res.status(500).json({
            message: "حدث خطأ أثناء إنشاء الاختبار"
        });
    }
});

// عرض اختبارات كورس معين
router.get("/course/:courseId", async (req, res) => {
    try {
        const exams = await Exam.find({
            course: req.params.courseId,
            isPublished: true
        }).select("-__v");

        res.json(exams);

    } catch (error) {
        res.status(500).json({
            message: "حدث خطأ أثناء جلب الاختبارات"
        });
    }
});

// عرض اختبار للطالب مع الأسئلة والاختيارات دون الإجابات الصحيحة
router.get("/:id", auth, async (req, res) => {
    try {
        const exam = await Exam.findOne({
            _id: req.params.id,
            isPublished: true
        }).populate({
            path: "questions",
            select: "questionText options marks"
        });

        if (!exam) {
            return res.status(404).json({
                message: "الاختبار غير موجود أو غير منشور"
            });
        }

        res.json(exam);

    } catch (error) {
        res.status(500).json({
            message: "حدث خطأ أثناء جلب الاختبار"
        });
    }
});

// إضافة سؤال للاختبار
router.post("/:id/questions", auth, adminOnly, async (req, res) => {
    try {
        const { questionText, options, correctAnswer, marks } = req.body;

        if (
            !questionText ||
            !Array.isArray(options) ||
            options.length < 2 ||
            !Number.isInteger(correctAnswer) ||
            correctAnswer < 0 ||
            correctAnswer >= options.length
        ) {
            return res.status(400).json({
                message: "بيانات السؤال غير صحيحة"
            });
        }

        const exam = await Exam.findById(req.params.id);

        if (!exam) {
            return res.status(404).json({
                message: "الاختبار غير موجود"
            });
        }

        const question = await Question.create({
            exam: exam._id,
            questionText,
            options,
            correctAnswer,
            marks
        });

        exam.questions.push(question._id);
        exam.totalMarks += question.marks;

        await exam.save();

        res.status(201).json({
            message: "تمت إضافة السؤال بنجاح",
            question
        });

    } catch (error) {
        res.status(500).json({
            message: "حدث خطأ أثناء إضافة السؤال"
        });
    }
});

module.exports = router;
