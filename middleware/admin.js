const admin = (req, res, next) => {
    if (!req.user || req.user.role !== "admin") {
        return res.status(403).json({
            message: "ليس لديك صلاحية للوصول إلى هذه الصفحة"
        });
    }

    next();
};

module.exports = admin;
