const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const auth = require("../middleware/auth");

const router = express.Router();

// إنشاء حساب جديد
router.post("/register", async (req, res) => {
    try {
        const {
            name,
            email,
            phone,
            password,
            grade
        } = req.body;

        if (!name || !email || !phone || !password || !grade) {
            return res.status(400).json({
                message: "يرجى إدخال جميع البيانات المطلوبة"
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                message: "كلمة المرور يجب أن تكون 8 أحرف على الأقل"
            });
        }

        const existingUser = await User.findOne({
            $or: [
                { email: email.toLowerCase().trim() },
                { phone: phone.trim() }
            ]
        });

        if (existingUser) {
            return res.status(409).json({
                message: "البريد الإلكتروني أو رقم الهاتف مسجل بالفعل"
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        const user = await User.create({
            name,
            email,
            phone,
            password: hashedPassword,
            grade
        });

        const token = jwt.sign(
            {
                id: user._id,
                role: user.role
            },
            process.env.JWT_SECRET,
            {
                expiresIn: "7d"
            }
        );

        res.status(201).json({
            message: "تم إنشاء الحساب بنجاح",
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                phone: user.phone,
                role: user.role,
                grade: user.grade
            }
        });

    } catch (error) {
        console.error("Register Error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء إنشاء الحساب"
        });
    }
});

// تسجيل الدخول
router.post("/login", async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                message: "يرجى إدخال البريد الإلكتروني وكلمة المرور"
            });
        }

        const user = await User.findOne({
            email: email.toLowerCase().trim()
        });

        if (!user) {
            return res.status(401).json({
                message: "بيانات تسجيل الدخول غير صحيحة"
            });
        }

        const isMatch = await bcrypt.compare(
            password,
            user.password
        );

        if (!isMatch) {
            return res.status(401).json({
                message: "بيانات تسجيل الدخول غير صحيحة"
            });
        }

        const token = jwt.sign(
            {
                id: user._id,
                role: user.role
            },
            process.env.JWT_SECRET,
            {
                expiresIn: "7d"
            }
        );

        res.json({
            message: "تم تسجيل الدخول بنجاح",
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                phone: user.phone,
                role: user.role,
                grade: user.grade
            }
        });

    } catch (error) {
        console.error("Login Error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء تسجيل الدخول"
        });
    }
});

// تعديل بيانات الطالب
router.patch("/profile", auth, async (req, res) => {
    try {
        const {
            name,
            phone,
            grade
        } = req.body;

        if (!name || !phone || !grade) {
            return res.status(400).json({
                message: "يرجى إدخال الاسم ورقم الهاتف والصف الدراسي"
            });
        }

        const cleanName = name.trim();
        const cleanPhone = phone.trim();
        const cleanGrade = grade.trim();

        if (!cleanName || !cleanPhone || !cleanGrade) {
            return res.status(400).json({
                message: "جميع البيانات مطلوبة"
            });
        }

        const existingPhone = await User.findOne({
            phone: cleanPhone,
            _id: { $ne: req.user.id }
        });

        if (existingPhone) {
            return res.status(409).json({
                message: "رقم الهاتف مستخدم بالفعل في حساب آخر"
            });
        }

        const user = await User.findByIdAndUpdate(
            req.user.id,
            {
                name: cleanName,
                phone: cleanPhone,
                grade: cleanGrade
            },
            {
                new: true,
                runValidators: true
            }
        ).select("-password");

        if (!user) {
            return res.status(404).json({
                message: "الحساب غير موجود"
            });
        }

        res.json({
            message: "تم تحديث بياناتك بنجاح",
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                phone: user.phone,
                role: user.role,
                grade: user.grade
            }
        });

    } catch (error) {
        console.error("Update Profile Error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء تحديث البيانات"
        });
    }
});

module.exports = router;
