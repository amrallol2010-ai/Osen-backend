const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
require("dotenv").config();

const app = express();

app.use(cors());
app.use(express.json());

// الاتصال بقاعدة البيانات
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

// الصفحة الرئيسية
app.get("/", (req, res) => {
    res.json({
        message: "OSEN English Academy Backend is Running 🚀"
    });
});

// التأكد من اتصال قاعدة البيانات قبل تشغيل مسارات API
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

// استدعاء الملفات
const auth = require("./middleware/auth");
const User = require("./models/User");

// مسارات الحسابات
const authRoutes = require("./routes/authRoutes");
app.use("/api/auth", authRoutes);

// مسارات الكورسات
const courseRoutes = require("./routes/courseRoutes");
app.use("/api/courses", courseRoutes);

// مسارات المحاضرات
const lessonRoutes = require("./routes/lessonRoutes");
app.use("/api/lessons", lessonRoutes);

// مسارات الاشتراكات
const enrollmentRoutes = require("./routes/enrollmentRoutes");
app.use("/api/enrollments", enrollmentRoutes);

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

        res.json({
            user
        });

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

// تصدير التطبيق إلى Vercel
module.exports = app;
