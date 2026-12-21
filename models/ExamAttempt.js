const mongoose = require("mongoose");

const answerSchema = new mongoose.Schema({
    question: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Question",
        required: true
    },

    selectedOption: {
        type: Number,
        default: null
    },

    textAnswer: {
        type: String,
        default: ""
    },

    isCorrect: {
        type: Boolean,
        default: false
    },

    marksAwarded: {
        type: Number,
        default: 0
    },

    isGraded: {
        type: Boolean,
        default: true
    }
});

const examAttemptSchema = new mongoose.Schema({
    exam: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Exam",
        required: true
    },

    student: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },

    answers: {
        type: [answerSchema],
        default: []
    },

    autoScore: {
        type: Number,
        default: 0
    },

    totalScore: {
        type: Number,
        default: 0
    },

    maxScore: {
        type: Number,
        default: 0
    },

    essayCount: {
        type: Number,
        default: 0
    },

    status: {
        type: String,
        enum: ["pending_review", "graded"],
        default: "pending_review"
    },

    submittedAt: {
        type: Date,
        default: Date.now
    },

    gradedAt: {
        type: Date,
        default: null
    }

}, {
    timestamps: true
});

examAttemptSchema.index({
    exam: 1,
    student: 1,
    submittedAt: -1
});

module.exports = mongoose.model(
    "ExamAttempt",
    examAttemptSchema
);
