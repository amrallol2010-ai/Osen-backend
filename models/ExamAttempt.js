const mongoose = require("mongoose");

const examAttemptAnswerSchema = new mongoose.Schema({
    question: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Question",
        required: true
    },

    type: {
        type: String,
        enum: ["multiple_choice", "essay"],
        required: true
    },

    textAnswer: {
        type: String,
        default: ""
    },

    selectedOption: {
        type: Number,
        default: null
    },

    isCorrect: {
        type: Boolean,
        default: null
    },

    awardedMarks: {
        type: Number,
        default: 0,
        min: 0
    },

    maxMarks: {
        type: Number,
        required: true,
        min: 0
    },

    isGraded: {
        type: Boolean,
        default: false
    }
}, { _id: false });

const examAttemptSchema = new mongoose.Schema({
    exam: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Exam",
        required: true,
        index: true
    },

    student: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        index: true
    },

    answers: {
        type: [examAttemptAnswerSchema],
        default: []
    },

    autoScore: {
        type: Number,
        default: 0,
        min: 0
    },

    totalScore: {
        type: Number,
        default: 0,
        min: 0
    },

    maxScore: {
        type: Number,
        required: true,
        min: 0
    },

    essayCount: {
        type: Number,
        default: 0,
        min: 0
    },

    status: {
        type: String,
        enum: ["in_progress", "pending_review", "graded"],
        default: "in_progress"
    },

    // مدة الاختبار بالدقائق وقت بدء المحاولة
    duration: {
        type: Number,
        required: true,
        min: 1,
        default: 30
    },

    startedAt: {
        type: Date,
        default: Date.now
    },

    expiresAt: {
        type: Date,
        default: null
    },

    submittedAt: {
        type: Date,
        default: null
    },

    gradedAt: {
        type: Date,
        default: null
    }
}, {
    timestamps: true
});

examAttemptSchema.index({ exam: 1, student: 1, submittedAt: -1 });
examAttemptSchema.index({ exam: 1, student: 1, status: 1 });

module.exports = mongoose.model("ExamAttempt", examAttemptSchema);
