const mongoose = require("mongoose");

const examSchema = new mongoose.Schema({
    title: {
        type: String,
        required: true,
        trim: true
    },

    description: {
        type: String,
        default: ""
    },

    course: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Course",
        required: true
    },

    duration: {
        type: Number,
        default: 30
    },

    totalMarks: {
        type: Number,
        default: 0
    },

    passingMarks: {
        type: Number,
        default: 0
    },

    questions: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "Question"
    }],

    isPublished: {
        type: Boolean,
        default: false
    },

    createdAt: {
        type: Date,
        default: Date.now
    }
});

module.exports = mongoose.model("Exam", examSchema);
