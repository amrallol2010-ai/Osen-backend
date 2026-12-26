const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
require("dotenv").config();

const app = express();

app.use(cors());
app.use(express.json());

let mongoConnectionPromise;

const connectDB = async () => {
    if (mongoose.connection.readyState === 1) {
        return;
    }

    if (!process.env.MONGO_URI) {
        throw new Error("MONGO_URI is missing");
    }

    if (!mongoConnectionPromise) {
        mongoConnectionPromise = mongoose.connect(
            process.env.MONGO_URI
        ).catch((error) => {
            mongoConnectionPromise = null;
            throw error;
        });
    }

    await mongoConnectionPromise;
};

app.get("/", (req, res) => {
    res.json({
        message: "OSEN English Academy Backend is Running 🚀"
    });
});

app.use("/api", async (req, res, next) => {
    try {
        await connectDB();
        next();
    } catch (error) {
        console.error("Database connection error:", error.message);

        res.status(503).json({
            server: "Online",
            database: "Disconnected",
            error: "Database connection failed"
        });
    }
});

// استدعاء المسارات والملفات
const auth = require("./middleware/auth");
const User = require("./models/User");

const authRoutes = require("./routes/authRoutes");
const courseRoutes = require("./routes/courseRoutes");
const lessonRoutes = require("./routes/lessonRoutes");
const enrollmentRoutes = require("./routes/enrollmentRoutes");
const uploadRoutes = require("./routes/uploadRoutes");
const examRoutes = require("./routes/examRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const examAttemptRoutes = require("./routes/examAttemptRoutes");
const supportRoutes = require("./routes/supportRoutes");

// ربط المسارات
app.use("/api/auth", authRoutes);
app.use("/api/courses", courseRoutes);
app.use("/api/lessons", lessonRoutes);
app.use("/api/enrollments", enrollmentRoutes);
app.use("/api/upload", uploadRoutes);
app.use("/api/exams", examRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/exam-attempts", examAttemptRoutes);
app.use("/api/support", supportRoutes);

// بيانات المستخدم الحالي
app.get("/api/auth/me", auth, async (req, res) => {
    try {
        const user = await User.findById(req.user.id)
            .select("-password");

        if (!user) {
            return res.status(404).json({
                message: "المستخدم غير موجود"
            });
        }

        res.json({ user });

    } catch (error) {
        console.error("Get user error:", error.message);

        res.status(500).json({
            message: "حدث خطأ أثناء جلب بيانات المستخدم"
        });
    }
});

// حالة السيرفر وقاعدة البيانات
app.get("/api/status", (req, res) => {
    res.json({
        server: "Online",
        database: mongoose.connection.readyState === 1
            ? "Connected"
            : "Disconnected"
    });
});

// معالجة الأخطاء
app.use((error, req, res, next) => {
    console.error("Server error:", error);

    if (res.headersSent) {
        return next(error);
    }

    res.status(500).json({
        message: "حدث خطأ داخلي في السيرفر"
    });
});

module.exports = app;
