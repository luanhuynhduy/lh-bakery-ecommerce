const { verifyAccessToken } = require('../utils/jwt.util');
const prisma = require('../config/database');

const authenticateJWT = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Vui lòng đăng nhập để tiếp tục.' });
  }

  const token = authHeader.split(' ')[1];
  try {
    req.user = verifyAccessToken(token);
    return next();
  } catch (error) {
    return res.status(403).json({ message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
  }
};

const requireAdmin = async (req, res, next) => {
  try {
    const userId = req.user?.id || req.user?.userId;
    if (!userId) {
      return res.status(401).json({ message: 'Vui lòng đăng nhập lại.' });
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });

    if (!dbUser || dbUser.role !== 'ADMIN') {
      return res.status(403).json({ message: 'Chỉ tài khoản Quản trị viên mới có quyền truy cập.' });
    }

    req.user.role = dbUser.role;
    return next();
  } catch (err) {
    console.error('requireAdmin error:', err);
    return res.status(500).json({ message: 'Lỗi kiểm tra quyền quản trị.' });
  }
};

const optionalAuthenticateJWT = async (req, _res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }
  const token = authHeader.split(' ')[1];
  try {
    const decoded = verifyAccessToken(token);
    const userId = decoded?.id || decoded?.userId;
    if (userId) {
      const dbUser = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, role: true },
      });
      if (dbUser) {
        req.user = { ...decoded, id: dbUser.id, role: dbUser.role };
      }
    }
  } catch (_) {
    // Token hết hạn hoặc không hợp lệ -> coi như khách vãng lai
  }
  return next();
};

module.exports = { authenticateJWT, requireAdmin, optionalAuthenticateJWT };