// تسجيل الدخول بدون كود تحقق مؤقتًا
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

        // إنشاء Token مباشرة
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

        res.status(500).json({
            message: "حدث خطأ أثناء تسجيل الدخول"
        });
    }
});
