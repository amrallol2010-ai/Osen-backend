const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
require("dotenv").config();

const app = express();

app.use(cors());
app.use(express.json());

// ربط مسارات تسجيل الحسابات
const authRoutes = require("./routes/authRoutes");
app.use("/api/auth", authRoutes);

// الصفحة الرئيسية للسيرفر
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
        console.error(
            "Database connection error:",
            error.message
        );
    });
