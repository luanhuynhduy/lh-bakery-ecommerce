const authService = require('../services/auth.service');

const register = async (req, res) => {
  try {
    const { fullName, email, password, phone } = req.body || {};
    if (!fullName || !email || !password) {
      return res.status(400).json({ message: 'Vui lòng nhập đầy đủ họ tên, email và mật khẩu.' });
    }
    if (typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ message: 'Mật khẩu cần tối thiểu 6 ký tự.' });
    }
    const data = await authService.registerLocal({ fullName, email, password, phone });
    return res.status(201).json({ message: 'Đăng ký tài khoản thành công!', ...data });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ message: err.message || 'Lỗi máy chủ.' });
  }
};

const login = async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ message: 'Vui lòng nhập email và mật khẩu.' });
    }
    const data = await authService.loginLocal({ email, password });
    return res.json({ message: 'Đăng nhập thành công!', ...data });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ message: err.message || 'Lỗi máy chủ.' });
  }
};

const googleFirebaseLogin = async (req, res) => {
  try {
    const { idToken } = req.body || {};
    if (!idToken) {
      return res.status(400).json({ message: 'Thiếu Firebase ID Token.' });
    }
    const data = await authService.loginWithFirebaseGoogle(idToken);
    return res.json({ message: 'Đăng nhập Google thành công!', ...data });
  } catch (err) {
    console.error('Firebase Auth Error:', err);
    return res.status(err.statusCode || 401).json({ message: err.message || 'Xác thực Google qua Firebase thất bại.' });
  }
};

const getMe = async (req, res) => {
  try {
    const user = await authService.getUserProfile(req.user.id);
    return res.json({ user });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ message: err.message || 'Lỗi máy chủ.' });
  }
};

const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!email || typeof email !== 'string' || !email.trim()) {
      return res.status(400).json({ message: 'Vui lòng nhập email của bạn.' });
    }
    const result = await authService.requestPasswordReset(email.trim());
    return res.json(result);
  } catch (err) {
    console.error('Forgot password error:', err);
    return res.status(err.statusCode || 500).json({ message: err.message || 'Không thể gửi email đặt lại mật khẩu.' });
  }
};

const resetPassword = async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body || {};
    if (!email || !otp || !newPassword) {
      return res.status(400).json({ message: 'Vui lòng nhập đầy đủ email, mã OTP và mật khẩu mới.' });
    }
    if (typeof newPassword !== 'string' || newPassword.length < 6) {
      return res.status(400).json({ message: 'Mật khẩu mới cần tối thiểu 6 ký tự.' });
    }
    const result = await authService.resetPasswordWithOtp({
      email: String(email).trim(),
      otp: String(otp),
      newPassword,
    });
    return res.json(result);
  } catch (err) {
    return res.status(err.statusCode || 500).json({ message: err.message || 'Không thể đặt lại mật khẩu.' });
  }
};

module.exports = {
  register,
  login,
  googleFirebaseLogin,
  getMe,
  forgotPassword,
  resetPassword,
};