const prisma = require('../config/database');
const { moderateComment } = require('./moderation.service');
const { notifyAllAdmins } = require('./order.service');

// Đọc bổ sung adminLiked, adminReply, adminRepliedAt bằng raw SQL để hoạt động ổn định cả khi chưa chạy prisma generate
const attachReviewAdminMeta = async (reviews) => {
  if (!Array.isArray(reviews) || reviews.length === 0) return reviews || [];
  const ids = reviews.map((r) => r.id).filter(Boolean);
  if (ids.length === 0) return reviews;

  try {
    const rows = await prisma.$queryRaw`
      SELECT "id", "adminLiked", "adminReply", "adminRepliedAt"
      FROM "Review"
      WHERE "id" = ANY(${ids})
    `;
    const metaMap = new Map(rows.map((row) => [row.id, row]));
    return reviews.map((rev) => {
      const meta = metaMap.get(rev.id);
      return {
        ...rev,
        adminLiked: Boolean(meta?.adminLiked ?? rev.adminLiked),
        adminReply: meta?.adminReply ?? rev.adminReply ?? null,
        adminRepliedAt: meta?.adminRepliedAt ?? rev.adminRepliedAt ?? null,
      };
    });
  } catch (_) {
    return reviews.map((rev) => ({
      ...rev,
      adminLiked: Boolean(rev.adminLiked),
      adminReply: rev.adminReply ?? null,
      adminRepliedAt: rev.adminRepliedAt ?? null,
    }));
  }
};

const getReviewsByProduct = async (productUrl, { viewerId = null, viewerRole = null } = {}) => {
  const isAdmin = viewerRole === 'ADMIN';
  const whereClause = isAdmin
    ? { productUrl, status: { in: ['APPROVED', 'PENDING_REVIEW'] } }
    : viewerId
      ? {
          productUrl,
          OR: [
            { status: 'APPROVED' },
            { status: 'PENDING_REVIEW', userId: viewerId },
          ],
        }
      : { productUrl, status: 'APPROVED' };

  const rawReviews = await prisma.review.findMany({
    where: whereClause,
    orderBy: { createdAt: 'desc' },
    include: {
      user: {
        select: {
          id: true,
          fullName: true,
          avatarUrl: true,
          role: true,
        },
      },
    },
  });

  const withMeta = await attachReviewAdminMeta(rawReviews);
  const reviews = isAdmin
    ? withMeta
    : withMeta.map((r) => ({
        ...r,
        moderationReason: r.userId === viewerId ? r.moderationReason : null,
        sentiment: undefined,
      }));
  const approvedReviews = reviews.filter((r) => r.status === 'APPROVED');
  const totalReviews = reviews.length;
  const approvedCount = approvedReviews.length;
  const averageRating =
    approvedCount > 0
      ? Number((approvedReviews.reduce((sum, r) => sum + r.rating, 0) / approvedCount).toFixed(1))
      : 0;

  return {
    totalReviews,
    approvedCount,
    pendingCount: totalReviews - approvedCount,
    averageRating,
    reviews,
  };
};

const createReview = async ({ userId, productUrl, productName, rating, content }) => {
  const safeRating = Math.min(5, Math.max(1, Number(rating) || 5));
  const cleanContent = String(content || '').trim();

  if (!cleanContent || cleanContent.length < 2) {
    const err = new Error('Nội dung bình luận quá ngắn.');
    err.statusCode = 400;
    throw err;
  }

  const mod = await moderateComment(cleanContent);
  const nextStatus = mod.isFlagged ? 'PENDING_REVIEW' : 'APPROVED';

  const review = await prisma.review.create({
    data: {
      userId,
      productUrl,
      productName: productName || 'Bánh kem LH Bakery',
      rating: safeRating,
      content: cleanContent,
      sentiment: mod.label || 'CLEAN',
      status: nextStatus,
      moderationReason: mod.isFlagged ? mod.reason : null,
    },
    include: {
      user: {
        select: {
          id: true,
          fullName: true,
          avatarUrl: true,
          role: true,
        },
      },
    },
  });

  if (mod.isFlagged) {
    await notifyAllAdmins({
      type: 'ADMIN_REVIEW_MODERATION',
      orderId: review.id,
      title: `Có bình luận cần duyệt (${mod.label})`,
      message: `Khách bình luận tại "${review.productName}": "${cleanContent.slice(0, 80)}" — Lý do: ${mod.reason}`,
    });
  }

  return {
    review,
    moderated: mod.isFlagged,
    status: nextStatus,
    moderation: mod,
  };
};

const deleteReview = async ({ reviewId, userId }) => {
  const existing = await prisma.review.findUnique({ where: { id: reviewId } });
  if (!existing) {
    const err = new Error('Không tìm thấy bình luận.');
    err.statusCode = 404;
    throw err;
  }

  if (existing.userId !== userId) {
    const dbUser = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });
    if (!dbUser || dbUser.role !== 'ADMIN') {
      const err = new Error('Bạn không có quyền xóa bình luận này.');
      err.statusCode = 403;
      throw err;
    }
  }

  await prisma.review.delete({ where: { id: reviewId } });
  return { message: 'Đã xóa bình luận.' };
};

module.exports = {
  getReviewsByProduct,
  createReview,
  deleteReview,
  attachReviewAdminMeta,
};
