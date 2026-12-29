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

const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

// Giới hạn số lần nhập sai OTP trong bộ nhớ (tối đa 5 lần / OTP)
const otpAttemptsMap = new Map();
const MAX_OTP_ATTEMPTS = 5;

const registerLocal = async ({ fullName, email, password, phone }) => {
  const cleanEmail = normalizeEmail(email);
  const cleanName = String(fullName || '').trim();
  if (!cleanName || !cleanEmail) {
    const err = new Error('Vui lòng nhập đầy đủ họ tên và email hợp lệ.');
    err.statusCode = 400;
    throw err;
  }
  if (typeof password !== 'string' || password.length < 6) {
    const err = new Error('Mật khẩu cần tối thiểu 6 ký tự.');
    err.statusCode = 400;
    throw err;
  }

  const existing = await prisma.user.findFirst({
    where: { email: { equals: cleanEmail, mode: 'insensitive' } },
  });
  if (existing) {
    const err = new Error('Email này đã được sử dụng.');
    err.statusCode = 409;
    throw err;
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: {
      fullName: cleanName,
      email: cleanEmail,
      phone: phone ? String(phone).trim() : null,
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
  const cleanEmail = normalizeEmail(email);
  const user = await prisma.user.findFirst({
    where: { email: { equals: cleanEmail, mode: 'insensitive' } },
  });
  if (!user || !user.password || typeof password !== 'string') {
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
  const { uid, name, picture } = decoded;
  const cleanEmail = normalizeEmail(decoded.email);

  if (!cleanEmail) {
    const err = new Error('Không lấy được địa chỉ email từ tài khoản Google.');
    err.statusCode = 400;
    throw err;
  }

  if (decoded.email_verified !== true) {
    const err = new Error('Email tài khoản Google chưa được xác minh.');
    err.statusCode = 401;
    throw err;
  }

  let user = await prisma.user.findFirst({
    where: { email: { equals: cleanEmail, mode: 'insensitive' } },
  });

  if (!user) {
    user = await prisma.user.create({
      data: {
        email: cleanEmail,
        fullName: name || cleanEmail.split('@')[0],
        avatarUrl: picture || null,
        firebaseUid: uid,
        provider: 'GOOGLE_FIREBASE',
      },
    });
  } else if (user.firebaseUid && user.firebaseUid !== uid) {
    const err = new Error('Tài khoản email này đã liên kết với một tài khoản Google khác.');
    err.statusCode = 403;
    throw err;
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

const hashOtp = (otp) =>
  crypto
    .createHmac('sha256', process.env.JWT_SECRET || 'lh-bakery-otp-key')
    .update(String(otp))
    .digest('hex');

const safeHashEqual = (a, b) => {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

const requestPasswordReset = async (email) => {
  const cleanEmail = normalizeEmail(email);
  const user = await prisma.user.findFirst({
    where: { email: { equals: cleanEmail, mode: 'insensitive' } },
  });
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
  otpAttemptsMap.delete(user.id);

  await sendResetOtpEmail({
    to: user.email,
    fullName: user.fullName,
    otp,
  });

  return { message: 'Mã OTP 6 số đã được gửi tới Gmail của bạn.' };
};

const resetPasswordWithOtp = async ({ email, otp, newPassword }) => {
  const cleanEmail = normalizeEmail(email);
  const user = await prisma.user.findFirst({
    where: { email: { equals: cleanEmail, mode: 'insensitive' } },
  });
  if (!user || !user.resetOtp || !user.resetOtpExpires) {
    const err = new Error('Yêu cầu đặt lại mật khẩu không hợp lệ hoặc chưa gửi mã OTP.');
    err.statusCode = 400;
    throw err;
  }

  if (new Date() > user.resetOtpExpires) {
    otpAttemptsMap.delete(user.id);
    const err = new Error('Mã OTP đã hết hạn. Vui lòng yêu cầu gửi lại mã mới.');
    err.statusCode = 400;
    throw err;
  }

  const submittedHash = hashOtp(String(otp || '').trim());
  const legacyHash = crypto.createHash('sha256').update(String(otp || '').trim()).digest('hex');
  if (!safeHashEqual(submittedHash, user.resetOtp) && !safeHashEqual(legacyHash, user.resetOtp)) {
    const attempts = (otpAttemptsMap.get(user.id) || 0) + 1;
    if (attempts >= MAX_OTP_ATTEMPTS) {
      otpAttemptsMap.delete(user.id);
      await prisma.user.update({
        where: { id: user.id },
        data: { resetOtp: null, resetOtpExpires: null },
      });
      const err = new Error('Bạn đã nhập sai OTP quá 5 lần. Mã OTP đã bị hủy, vui lòng gửi lại mã mới.');
      err.statusCode = 429;
      throw err;
    }
    otpAttemptsMap.set(user.id, attempts);
    const err = new Error(`Mã OTP không chính xác (còn ${MAX_OTP_ATTEMPTS - attempts} lần thử).`);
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
  otpAttemptsMap.delete(user.id);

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