const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
require("dotenv").config();

const app = express();

app.use(cors());
app.use(express.json());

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
        res.status(500).json({
            message: "حدث خطأ أثناء جلب بيانات المستخدم"
        });
    }
});

// الصفحة الرئيسية
app.get("/", (req, res) => {
    res.json({
        message: "OSEN English Academy Backend is Running 🚀"
    });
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

// تشغيل السيرفر
const PORT = process.env.PORT || 3000;

mongoose.connect(process.env.MONGO_URI)
    .then(() => {
        console.log("MongoDB Connected Successfully");

        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });
    })
    .catch((error) => {
        console.error("Database connection error:", error.message);
    });
