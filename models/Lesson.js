const mongoose = require("mongoose");

const lessonSchema = new mongoose.Schema({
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

    videoUrl: {
        type: String,
        required: true
    },

    duration: {
        type: String,
        default: "00:00"
    },

    order: {
        type: Number,
        default: 1
    },

    attachments: [{
        name: String,
        url: String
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

module.exports = mongoose.model("Lesson", lessonSchema);
