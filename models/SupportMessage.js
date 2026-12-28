const mongoose = require("mongoose");

const supportReplySchema = new mongoose.Schema({
    sender: {
        type: String,
        enum: ["admin", "student"],
        required: true
    },

    message: {
        type: String,
        required: true,
        trim: true
    },

    createdAt: {
        type: Date,
        default: Date.now
    }
});

const supportMessageSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },

    name: {
        type: String,
        required: true
    },

    email: {
        type: String,
        required: true
    },

    subject: {
        type: String,
        required: true
    },

    message: {
        type: String,
        required: true
    },

    reply: {
        type: String,
        default: ""
    },

    replies: {
        type: [supportReplySchema],
        default: []
    },

    status: {
        type: String,
        enum: ["new", "in_progress", "replied", "closed"],
        default: "new"
    }

}, {
    timestamps: true
});

module.exports = mongoose.model("SupportMessage", supportMessageSchema);
