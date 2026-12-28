const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");

const User = require("../models/User");
const LoginOTP = require("../models/LoginOTP");
const PasswordResetOTP = require("../models/PasswordResetOTP");
const auth = require("../middleware/auth");

const router = express.Router();

// إعدادات Resend
const RESEND_API_KEY = process.env.RESEND_API_KEY;
const SENDER_EMAIL = "onboarding@resend.dev";

// إنشاء كود تحقق من 6 أرقام
function generateOTP() {
    return crypto.randomInt(100000, 1000000).toString();
}

// تشفير الكود
function hashOTP(code) {
    return crypto
        .createHash("sha256")
        .update(code)
        .digest("hex");
}

// إرسال كود التحقق باستخدام Resend
async function sendOTPEmail(email, code, purpose = "login") {
    if (!RESEND_API_KEY) {
        throw new Error("RESEND_API_KEY is missing");
    }

    const isPasswordReset = purpose === "password_reset";

    const subject = isPasswordReset
        ? "كود استعادة كلمة المرور - OSEN"
        : "كود تأكيد تسجيل الدخول - OSEN";

    const title = isPasswordReset
        ? "استعادة كلمة المرور"
        : "تأكيد تسجيل الدخول";

    const description = isPasswordReset
        ? "كود استعادة كلمة المرور الخاص بك:"
        : "كود تأكيد تسجيل الدخول الخاص بك:";

    const warning = isPasswordReset
        ? "إذا لم تطلب استعادة كلمة المرور، يمكنك تجاهل هذه الرسالة."
        : "إذا لم تطلب تسجيل الدخول، يمكنك تجاهل هذه الرسالة.";

    const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${RESEND_API_KEY}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            from: `OSEN English Academy <${SENDER_EMAIL}>`,
            to: [email],
            subject,
            html: `
                <div style="
                    font-family:Arial;
                    text-align:center;
                    direction:rtl;
                    padding:30px;
                    background:#111;
                    color:white;
                    border-radius:12px;
                ">
                    <h2 style="color:#d6b45b">
                        OSEN English Academy
                    </h2>

                    <h3>${title}</h3>

                    <p>${description}</p>

                    <h1 style="
                        letter-spacing:8px;
                        color:#d6b45b;
                        font-size:36px;
                    ">
                        ${code}
                    </h1>

                    <p>الكود صالح لمدة 5 دقائق فقط.</p>

                    <p style="color:#999">
                        ${warning}
                    </p>
                </div>
            `
        })
    });

    const result = await response.json();

    if (!response.ok) {
        console.error("Resend Error:", result);

        throw new Error(
            result.message || "Failed to send verification email"
        );
    }

    return result;
}


// ==========================================
// إنشاء حساب جديد
// ==========================================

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

        const cleanEmail = email.toLowerCase().trim();

        const existingUser = await User.findOne({
            $or: [
                { email: cleanEmail },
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
            email: cleanEmail,
            phone: phone.trim(),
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


// ==========================================
// تسجيل الدخول بدون كود تحقق مؤقتًا
// ==========================================

router.post("/login", async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                message: "يرجى إدخال البريد الإلكتروني وكلمة المرور"
            });
        }

        const cleanEmail = email.toLowerCase().trim();

        const user = await User.findOne({
            email: cleanEmail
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

        // حذف أي أكواد تسجيل دخول قديمة
        await LoginOTP.deleteMany({
            userId: user._id
        });

        // إنشاء Token مباشرة بدون OTP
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

        return res.json({
            message: "تم تسجيل الدخول بنجاح",
            requiresVerification: false,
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

        return res.status(500).json({
            message: "حدث خطأ أثناء تسجيل الدخول"
        });
    }
});


// ==========================================
// تأكيد كود تسجيل الدخول (قديم - غير مستخدم حاليًا)
// ==========================================

router.post("/verify-login", async (req, res) => {
    try {
        const { email, code } = req.body;

        if (!email || !code) {
            return res.status(400).json({
                message: "يرجى إدخال البريد الإلكتروني وكود التحقق"
            });
        }

        const cleanEmail = email.toLowerCase().trim();

        const user = await User.findOne({
            email: cleanEmail
        });

        if (!user) {
            return res.status(401).json({
                message: "بيانات التحقق غير صحيحة"
            });
        }

        const otp = await LoginOTP.findOne({
            userId: user._id
        });

        if (!otp) {
            return res.status(400).json({
                message: "لا يوجد كود تحقق صالح، يرجى تسجيل الدخول مرة أخرى"
            });
        }

        if (otp.expiresAt.getTime() < Date.now()) {
            await LoginOTP.deleteMany({
                userId: user._id
            });

            return res.status(400).json({
                message: "انتهت صلاحية الكود، يرجى تسجيل الدخول مرة أخرى"
            });
        }

        if (otp.attempts >= 5) {
            await LoginOTP.deleteMany({
                userId: user._id
            });

            return res.status(429).json({
                message: "تم تجاوز عدد المحاولات المسموح، سجل الدخول مرة أخرى"
            });
        }

        if (hashOTP(String(code).trim()) !== otp.codeHash) {
            otp.attempts += 1;
            await otp.save();

            return res.status(400).json({
                message: "كود التحقق غير صحيح"
            });
        }

        // حذف الكود بعد استخدامه
        await LoginOTP.deleteMany({
            userId: user._id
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

        res.json({
            message: "تم تأكيد تسجيل الدخول بنجاح",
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
        console.error("Verify Login Error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء التحقق من الكود"
        });
    }
});


// ==========================================
// استعادة كلمة المرور
// ==========================================

// الخطوة الأولى: طلب كود استعادة كلمة المرور

router.post("/forgot-password", async (req, res) => {
    try {
        const { email } = req.body;

        if (!email) {
            return res.status(400).json({
                message: "يرجى إدخال البريد الإلكتروني"
            });
        }

        const cleanEmail = email.toLowerCase().trim();

        const user = await User.findOne({
            email: cleanEmail
        });

        const generalMessage =
            "إذا كان البريد الإلكتروني مسجلًا، فسيتم إرسال كود الاستعادة إليه.";

        if (!user) {
            return res.json({
                message: generalMessage
            });
        }

        // حذف أكواد الاستعادة السابقة
        await PasswordResetOTP.deleteMany({
            userId: user._id
        });

        const code = generateOTP();

        await PasswordResetOTP.create({
            userId: user._id,
            codeHash: hashOTP(code),
            expiresAt: new Date(Date.now() + 5 * 60 * 1000)
        });

        // إرسال الكود
        try {
            await sendOTPEmail(
                user.email,
                code,
                "password_reset"
            );

        } catch (emailError) {
            console.error("Password Reset Email Error:", emailError);

            await PasswordResetOTP.deleteMany({
                userId: user._id
            });
        }

        res.json({
            message: generalMessage
        });

    } catch (error) {
        console.error("Forgot Password Error:", error);

        res.status(500).json({
            message: "حدث خطأ، حاول مرة أخرى"
        });
    }
});


// الخطوة الثانية: التحقق من كود استعادة كلمة المرور

router.post("/verify-reset-code", async (req, res) => {
    try {
        const { email, code } = req.body;

        if (!email || !code) {
            return res.status(400).json({
                message: "يرجى إدخال البريد الإلكتروني وكود الاستعادة"
            });
        }

        const cleanEmail = email.toLowerCase().trim();

        const user = await User.findOne({
            email: cleanEmail
        });

        if (!user) {
            return res.status(400).json({
                message: "كود الاستعادة غير صحيح أو انتهت صلاحيته"
            });
        }

        const otp = await PasswordResetOTP.findOne({
            userId: user._id
        });

        if (!otp) {
            return res.status(400).json({
                message: "لا يوجد كود استعادة صالح، اطلب كودًا جديدًا"
            });
        }

        if (otp.expiresAt.getTime() < Date.now()) {
            await PasswordResetOTP.deleteMany({
                userId: user._id
            });

            return res.status(400).json({
                message: "انتهت صلاحية الكود، اطلب كودًا جديدًا"
            });
        }

        if (otp.attempts >= 5) {
            await PasswordResetOTP.deleteMany({
                userId: user._id
            });

            return res.status(429).json({
                message: "تم تجاوز عدد المحاولات، اطلب كودًا جديدًا"
            });
        }

        if (hashOTP(String(code).trim()) !== otp.codeHash) {
            otp.attempts += 1;
            await otp.save();

            return res.status(400).json({
                message: "كود الاستعادة غير صحيح"
            });
        }

        // حذف كود الاستعادة بعد نجاح التحقق
        await PasswordResetOTP.deleteMany({
            userId: user._id
        });

        const resetToken = jwt.sign(
            {
                id: user._id,
                purpose: "password_reset"
            },
            process.env.JWT_SECRET,
            {
                expiresIn: "10m"
            }
        );

        res.json({
            message: "تم التحقق من الكود بنجاح",
            resetToken
        });

    } catch (error) {
        console.error("Verify Reset Code Error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء التحقق من الكود"
        });
    }
});


// الخطوة الثالثة: حفظ كلمة المرور الجديدة

router.post("/reset-password", async (req, res) => {
    try {
        const {
            resetToken,
            newPassword
        } = req.body;

        if (!resetToken || !newPassword) {
            return res.status(400).json({
                message: "يرجى إدخال رمز التحقق وكلمة المرور الجديدة"
            });
        }

        if (newPassword.length < 8) {
            return res.status(400).json({
                message: "كلمة المرور يجب أن تكون 8 أحرف على الأقل"
            });
        }

        let decoded;

        try {
            decoded = jwt.verify(
                resetToken,
                process.env.JWT_SECRET
            );

        } catch (tokenError) {
            return res.status(401).json({
                message: "انتهت صلاحية جلسة الاستعادة، ابدأ من جديد"
            });
        }

        if (decoded.purpose !== "password_reset") {
            return res.status(401).json({
                message: "رمز الاستعادة غير صالح"
            });
        }

        const user = await User.findById(decoded.id);

        if (!user) {
            return res.status(404).json({
                message: "الحساب غير موجود"
            });
        }

        const hashedPassword = await bcrypt.hash(
            newPassword,
            12
        );

        user.password = hashedPassword;

        await user.save();

        // حذف أي أكواد استعادة متبقية
        await PasswordResetOTP.deleteMany({
            userId: user._id
        });

        res.json({
            message: "تم تغيير كلمة المرور بنجاح، يمكنك تسجيل الدخول الآن"
        });

    } catch (error) {
        console.error("Reset Password Error:", error);

        res.status(500).json({
            message: "حدث خطأ أثناء تغيير كلمة المرور"
        });
    }
});


// ==========================================
// تعديل بيانات الطالب
// ==========================================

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


// ==========================================
// عرض جميع الطلاب المسجلين في المنصة - للمدير فقط
// ==========================================

router.get("/students", auth, async (req, res) => {
    try {
        // التأكد من أن المستخدم الحالي مدير
        if (!req.user || req.user.role !== "admin") {
            return res.status(403).json({
                message: "غير مسموح لك بعرض بيانات الطلاب"
            });
        }

        const page = Math.max(
            parseInt(req.query.page, 10) || 1,
            1
        );

        const limit = Math.min(
            Math.max(parseInt(req.query.limit, 10) || 50, 1),
            100
        );

        const search = String(req.query.search || "").trim();

        const filter = {
            role: "student"
        };

        if (search) {
            const escapedSearch = search.replace(
                /[.*+?^${}()|[\]\\]/g,
                "\\$&"
            );

            const searchRegex = new RegExp(escapedSearch, "i");

            filter.$or = [
                { name: searchRegex },
                { email: searchRegex },
                { phone: searchRegex },
                { grade: searchRegex }
            ];
        }

        const [students, total] = await Promise.all([
            User.find(filter)
                .select("-password -__v")
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean(),

            User.countDocuments(filter)
        ]);

        return res.json({
            students,
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit)
        });

    } catch (error) {
        console.error("Get All Students Error:", error);

        return res.status(500).json({
            message: "حدث خطأ أثناء جلب بيانات الطلاب"
        });
    }
});


module.exports = router;
