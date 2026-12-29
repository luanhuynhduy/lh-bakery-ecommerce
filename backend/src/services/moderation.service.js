const axios = require('axios');

const AI_BASE_URL = (process.env.AI_SERVICE_URL || '').replace(/\/+$/, '');
const AI_MODERATE_URL =
  process.env.AI_MODERATE_URL ||
  (AI_BASE_URL ? `${AI_BASE_URL}/api/ai/moderate-comment` : (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:8000/api/ai/moderate-comment'));

const AI_MODERATE_TIMEOUT_MS = Number(process.env.AI_MODERATE_TIMEOUT_MS || 8000);

const FALLBACK_BAD_PATTERNS = [
  /(?<![\p{L}\p{N}_])(dm|đm|dmm|đmm|vcl|vl|vkl|cc|clm|cmm|đéo|deo|đụ|địt|lồn|cặc|cac|buồi|ngu\s*vl|óc\s*chó|oc\s*cho|chó\s*đẻ|khốn\s*nạn|mất\s*dạy|rác\s*rưởi|cứt)(?![\p{L}\p{N}_])/iu,
  /(?<![\p{L}\p{N}_])(fuck|fucking|fucker|shit|bullshit|bitch|asshole|bastard|dick|pussy|cunt|motherfucker|wtf|stfu|dumbass|idiot)(?![\p{L}\p{N}_])/iu,
];

const FALLBACK_SPAM_PATTERN =
  /(?:https?:\/\/|www\.|bit\.ly|t\.me\/|zalo\.me|vay\s*tien|no\s*hu|casino|kiem\s*tien|click\s*here|(.)\1{6,})/iu;

const fallbackModerate = (content) => {
  const text = String(content || '').trim();
  for (const re of FALLBACK_BAD_PATTERNS) {
    const m = text.match(re);
    if (m) {
      return {
        label: 'TOXIC',
        isFlagged: true,
        confidence: 0.9,
        reason: `Phát hiện ngôn từ không phù hợp (${m[0]})`,
        matchedTerms: [m[0]],
      };
    }
  }
  if (FALLBACK_SPAM_PATTERN.test(text)) {
    return {
      label: 'SPAM',
      isFlagged: true,
      confidence: 0.9,
      reason: 'Phát hiện nội dung quảng cáo, đường link hoặc spam',
      matchedTerms: [],
    };
  }
  return {
    label: 'CLEAN',
    isFlagged: false,
    confidence: 0.8,
    reason: 'Bình luận hợp lệ',
    matchedTerms: [],
  };
};

const moderateComment = async (content) => {
  const clean = String(content || '').trim();
  if (!clean) {
    return { label: 'CLEAN', isFlagged: false, confidence: 1, reason: '' };
  }

  if (AI_MODERATE_URL) {
    try {
      const { data } = await axios.post(
        AI_MODERATE_URL,
        { content: clean },
        { timeout: AI_MODERATE_TIMEOUT_MS }
      );
      if (data && typeof data.isFlagged === 'boolean') {
        return data;
      }
    } catch (err) {
      console.warn('[Moderation] AI service unavailable, using fallback:', err.message);
    }
  }

  return fallbackModerate(clean);
};

module.exports = {
  moderateComment,
};
