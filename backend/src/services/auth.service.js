const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const prisma = require('../config/database');
const firebaseAdmin = require('../config/firebaseAdmin');
const { generateAccessToken } = require('../utils/jwt.util');
const { sendResetOtpEmail } = require('../utils/mailer.util');

const formatUser = (user) => ({
  id: user.id,
  email: user.email,
  fullName: user.fullName,
  phone: user.phone,
  avatarUrl: user.avatarUrl,
  provider: user.provider,
  role: user.role,
});

const registerLocal = async ({ fullName, email, password, phone }) => {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    const err = new Error('Email này đã được sử dụng.');
    err.statusCode = 409;
    throw err;
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: {
      fullName,
      email,
      phone: phone || null,
      password: hashedPassword,
      provider: 'LOCAL',
    },
  });

  return {
    token: generateAccessToken(user),
    user: formatUser(user),
  };
};

const loginLocal = async ({ email, password }) => {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.password) {
    const err = new Error('Email hoặc mật khẩu không chính xác.');
    err.statusCode = 401;
    throw err;
  }

  const isValid = await bcrypt.compare(password, user.password);
  if (!isValid) {
    const err = new Error('Email hoặc mật khẩu không chính xác.');
    err.statusCode = 401;
    throw err;
  }

  return {
    token: generateAccessToken(user),
    user: formatUser(user),
  };
};

const loginWithFirebaseGoogle = async (idToken) => {
  const decoded = await firebaseAdmin.auth().verifyIdToken(idToken);
  const { uid, email, name, picture } = decoded;

  if (!email) {
    const err = new Error('Không lấy được địa chỉ email từ tài khoản Google.');
    err.statusCode = 400;
    throw err;
  }

  let user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    user = await prisma.user.create({
      data: {
        email,
        fullName: name || email.split('@')[0],
        avatarUrl: picture || null,
        firebaseUid: uid,
        provider: 'GOOGLE_FIREBASE',
      },
    });
  } else if (!user.firebaseUid) {
    user = await prisma.user.update({
      where: { id: user.id },
      data: {
        firebaseUid: uid,
        avatarUrl: user.avatarUrl || picture || null,
      },
    });
  }

  return {
    token: generateAccessToken(user),
    user: formatUser(user),
  };
};

const getUserProfile = async (userId) => {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    const err = new Error('Không tìm thấy tài khoản.');
    err.statusCode = 404;
    throw err;
  }
  return formatUser(user);
};

const hashOtp = (otp) => crypto.createHash('sha256').update(String(otp)).digest('hex');

const requestPasswordReset = async (email) => {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    const err = new Error('Email này chưa được đăng ký trong hệ thống.');
    err.statusCode = 404;
    throw err;
  }

  // Tạo OTP 6 số ngẫu nhiên, hết hạn sau 10 phút
  const otp = String(crypto.randomInt(100000, 1000000));
  const hashedOtp = hashOtp(otp);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  await prisma.user.update({
    where: { id: user.id },
    data: {
      resetOtp: hashedOtp,
      resetOtpExpires: expiresAt,
    },
  });

  await sendResetOtpEmail({
    to: user.email,
    fullName: user.fullName,
    otp,
  });

  return { message: 'Mã OTP 6 số đã được gửi tới Gmail của bạn.' };
};

const resetPasswordWithOtp = async ({ email, otp, newPassword }) => {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.resetOtp || !user.resetOtpExpires) {
    const err = new Error('Yêu cầu đặt lại mật khẩu không hợp lệ hoặc chưa gửi mã OTP.');
    err.statusCode = 400;
    throw err;
  }

  if (new Date() > user.resetOtpExpires) {
    const err = new Error('Mã OTP đã hết hạn. Vui lòng yêu cầu gửi lại mã mới.');
    err.statusCode = 400;
    throw err;
  }

  if (hashOtp(otp.trim()) !== user.resetOtp) {
    const err = new Error('Mã OTP không chính xác.');
    err.statusCode = 400;
    throw err;
  }

  const hashedPassword = await bcrypt.hash(newPassword, 10);

  await prisma.user.update({
    where: { id: user.id },
    data: {
      password: hashedPassword,
      resetOtp: null,
      resetOtpExpires: null,
    },
  });

  return { message: 'Đặt lại mật khẩu thành công! Bạn có thể đăng nhập ngay.' };
};

module.exports = {
  registerLocal,
  loginLocal,
  loginWithFirebaseGoogle,
  getUserProfile,
  requestPasswordReset,
  resetPasswordWithOtp,
};