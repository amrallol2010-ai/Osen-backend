const mongoose = require("mongoose");

const courseSchema = new mongoose.Schema({
    title: {
        type: String,
        required: true,
        trim: true
    },

    description: {
        type: String,
        default: ""
    },

    teacher: {
        type: String,
        default: "أسامة مصطفى"
    },

    grade: {
        type: String,
        required: true
    },

    subject: {
        type: String,
        default: "اللغة الإنجليزية"
    },

    price: {
        type: Number,
        default: 0
    },

    thumbnail: {
        type: String,
        default: ""
    },

    // ملفات PDF الخاصة بالكورس
    pdfFiles: {
        type: [{
            title: {
                type: String,
                required: true,
                trim: true
            },

            url: {
                type: String,
                required: true
            },

            publicId: {
                type: String,
                default: ""
            },

            uploadedAt: {
                type: Date,
                default: Date.now
            }
        }],
        default: []
    },

    isFree: {
        type: Boolean,
        default: false
    },

    isPublished: {
        type: Boolean,
        default: false
    },

    createdAt: {
        type: Date,
        default: Date.now
    }
});

module.exports = mongoose.model("Course", courseSchema);
