const mongoose = require("mongoose");

const passwordResetOTPSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },

    codeHash: {
        type: String,
        required: true
    },

    expiresAt: {
        type: Date,
        required: true
    },

    attempts: {
        type: Number,
        default: 0
    }
}, {
    timestamps: true
});

// حذف كود الاستعادة تلقائيًا بعد انتهاء صلاحيته
passwordResetOTPSchema.index(
    { expiresAt: 1 },
    { expireAfterSeconds: 0 }
);

module.exports = mongoose.model(
    "PasswordResetOTP",
    passwordResetOTPSchema
);
