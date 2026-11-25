const prisma = require('../config/database');

const getReviewsByProduct = async (productUrl) => {
  const reviews = await prisma.review.findMany({
    where: { productUrl },
    orderBy: { createdAt: 'desc' },
    include: {
      user: {
        select: {
          id: true,
          fullName: true,
          avatarUrl: true,
        },
      },
    },
  });

  const totalReviews = reviews.length;
  const averageRating =
    totalReviews > 0
      ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / totalReviews).toFixed(1))
      : 0;

  return {
    totalReviews,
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

  return prisma.review.create({
    data: {
      userId,
      productUrl,
      productName: productName || 'Bánh kem LH Bakery',
      rating: safeRating,
      content: cleanContent,
    },
    include: {
      user: {
        select: {
          id: true,
          fullName: true,
          avatarUrl: true,
        },
      },
    },
  });
};

const deleteReview = async ({ reviewId, userId, userRole }) => {
  const existing = await prisma.review.findUnique({ where: { id: reviewId } });
  if (!existing) {
    const err = new Error('Không tìm thấy bình luận.');
    err.statusCode = 404;
    throw err;
  }

  if (existing.userId !== userId && userRole !== 'ADMIN') {
    const err = new Error('Bạn không có quyền xóa bình luận này.');
    err.statusCode = 403;
    throw err;
  }

  await prisma.review.delete({ where: { id: reviewId } });
  return { message: 'Đã xóa bình luận.' };
};

module.exports = {
  getReviewsByProduct,
  createReview,
  deleteReview,
};