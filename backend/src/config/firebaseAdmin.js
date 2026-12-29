const fs = require('fs');
const path = require('path');

let initError = null;
let firebaseAppMod = null;
let firebaseAuthMod = null;

const loadFirebaseModules = () => {
  if (!firebaseAppMod) firebaseAppMod = require('firebase-admin/app');
  if (!firebaseAuthMod) firebaseAuthMod = require('firebase-admin/auth');
  return { ...firebaseAppMod, ...firebaseAuthMod };
};

const resolveServiceAccount = () => {
  // 1. JSON string (hoặc base64 JSON) qua biến môi trường cho cloud deploy (Render/Railway)
  if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON.trim();
    const jsonStr = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
    const parsed = JSON.parse(jsonStr);
    if (parsed.private_key) {
      parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
    }
    return parsed;
  }

  // 2. Tách 3 biến môi trường riêng lẻ
  if (
    process.env.FIREBASE_PROJECT_ID &&
    process.env.FIREBASE_CLIENT_EMAIL &&
    process.env.FIREBASE_PRIVATE_KEY
  ) {
    return {
      project_id: process.env.FIREBASE_PROJECT_ID,
      client_email: process.env.FIREBASE_CLIENT_EMAIL,
      private_key: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
    };
  }

  // 3. File local (chỉ dùng cho môi trường dev nội bộ)
  const serviceAccountPath = path.resolve(
    process.cwd(),
    process.env.FIREBASE_SERVICE_ACCOUNT_PATH || './src/config/firebase-service-account.json'
  );
  if (fs.existsSync(serviceAccountPath)) {
    return JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));
  }

  return null;
};

const ensureInitialized = () => {
  const { initializeApp, cert, getApps } = loadFirebaseModules();
  if (getApps().length > 0) return;
  const serviceAccount = resolveServiceAccount();
  if (!serviceAccount) {
    const err = new Error(
      'Chưa cấu hình Firebase Admin (FIREBASE_SERVICE_ACCOUNT_JSON hoặc file firebase-service-account.json).'
    );
    err.statusCode = 503;
    throw err;
  }
  initializeApp({ credential: cert(serviceAccount) });
};

try {
  if (resolveServiceAccount()) {
    ensureInitialized();
  } else {
    console.warn(
      '[FirebaseAdmin] Không tìm thấy cấu hình Firebase Admin — đăng nhập Google sẽ tạm ngưng cho tới khi cấu hình biến môi trường.'
    );
  }
} catch (err) {
  initError = err;
  console.error('[FirebaseAdmin] Lỗi khởi tạo Firebase Admin:', err.message);
}

module.exports = {
  auth: () => {
    if (initError) {
      const err = new Error('Lỗi cấu hình Firebase Admin trên máy chủ.');
      err.statusCode = 503;
      throw err;
    }
    ensureInitialized();
    const { getAuth } = loadFirebaseModules();
    return getAuth();
  },
};