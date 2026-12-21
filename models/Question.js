const mongoose = require("mongoose");

const questionSchema = new mongoose.Schema({
    exam: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Exam",
        required: true
    },

    questionText: {
        type: String,
        required: true,
        trim: true
    },

    type: {
        type: String,
        enum: ["multiple_choice", "essay"],
        default: "multiple_choice",
        required: true
    },

    // اختيارات السؤال الاختياري
    options: {
        type: [{
            type: String,
            trim: true
        }],
        default: []
    },

    // رقم الإجابة الصحيحة (يبدأ من صفر)
    correctAnswer: {
        type: Number,
        required: function () {
            return this.type === "multiple_choice";
        }
    },

    // إجابة نموذجية اختيارية للسؤال المقالي
    modelAnswer: {
        type: String,
        default: "",
        trim: true
    },

    marks: {
        type: Number,
        default: 1,
        min: 1
    }
});

module.exports = mongoose.model("Question", questionSchema);
