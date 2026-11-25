const reviewService = require('../services/review.service');

const getReviews = async (req, res) => {
  try {
    const { url } = req.query;
    if (!url) {
      return res.status(400).json({ message: 'Thiếu đường dẫn sản phẩm.' });
    }
    const data = await reviewService.getReviewsByProduct(url);
    return res.json(data);
  } catch (err) {
    console.error('Get reviews error:', err);
    return res.status(500).json({ message: 'Không thể tải danh sách bình luận.' });
  }
};

const addReview = async (req, res) => {
  try {
    const { productUrl, productName, rating, content } = req.body;
    if (!productUrl || !content) {
      return res.status(400).json({ message: 'Vui lòng nhập nội dung bình luận.' });
    }
    const review = await reviewService.createReview({
      userId: req.user.id,
      productUrl,
      productName,
      rating,
      content,
    });
    return res.status(201).json({ message: 'Cảm ơn bạn đã gửi bình luận!', review });
  } catch (err) {
    console.error('Create review error:', err);
    return res.status(err.statusCode || 500).json({ message: err.message || 'Không thể gửi bình luận.' });
  }
};

const removeReview = async (req, res) => {
  try {
    const result = await reviewService.deleteReview({
      reviewId: req.params.id,
      userId: req.user.id,
      userRole: req.user.role,
    });
    return res.json(result);
  } catch (err) {
    return res.status(err.statusCode || 500).json({ message: err.message || 'Không thể xóa bình luận.' });
  }
};

module.exports = {
  getReviews,
  addReview,
  removeReview,
};