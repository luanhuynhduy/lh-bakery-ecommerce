# Hướng Dẫn Đưa Toàn Bộ Hệ Thống LH Bakery Lên Server Miễn Phí

Hệ thống gồm 4 thành phần, trong đó **AI Server dùng PyTorch + ResNet50** (cần nhiều RAM), vì vậy không nên gom toàn bộ lên 1 nền tảng duy nhất như Vercel Free hay Render Free (Render Free chỉ có 512 MB RAM sẽ bị lỗi OOM khi chạy PyTorch).

## Kiến trúc Deploy Miễn Phí Tối Ưu Nhất

| Thành phần | Nền tảng miễn phí khuyên dùng | Lý do chọn |
| :--- | :--- | :--- |
| **1. Database (PostgreSQL)** | **Neon.tech** (hoặc **Supabase**) | Miễn phí vĩnh viễn (512 MB), có sẵn SSL, không tự xóa sau 30 ngày như Render Free DB. |
| **2. AI Server (FastAPI + PyTorch)** | **Hugging Face Spaces (Docker)** | **Miễn phí 16 GB RAM, 2 vCPU** — dư sức chạy ResNet50 + TF-IDF + GBR mượt mà, không bị OOM. Đã tạo sẵn `ai-service/Dockerfile`. |
| **3. Backend (Node/Express/Prisma)** | **Render.com** (hoặc **Koyeb**) | Chạy Express 5 ổn định, giữ được cache crawler 10 phút và kết nối Prisma tốt hơn Serverless. |
| **4. Frontend (React 19 + Vite)** | **Vercel** | Miễn phí, tốc độ tải cực nhanh, tự động build khi push GitHub. Đã tạo sẵn `frontend/vercel.json`. |

---

## Bước 0: Chuẩn bị & Push mã nguồn lên GitHub

Đảm bảo các file model đã huấn luyện trong `ai-service/data/` (`cakes_dataset.csv`, `image_embeddings.npy`, `color_histograms.npy`, `comment_moderator.joblib`, `demand_forecaster.joblib`, `moderation_lexicon.json`) được commit lên repo (nhưng **KHÔNG** commit `.env` hay `firebase-service-account.json` — `.gitignore` đã chặn sẵn):

```powershell
cd d:\bakery-web\midnight-bakery
git add -A
git commit -m "Fix system logic and prepare cloud deployment"
git push origin main
```

---

## Bước 1: Tạo PostgreSQL trên Neon.tech (2 phút)

1. Vào [https://neon.tech](https://neon.tech) → đăng nhập bằng GitHub → **Create Project** (chọn Region gần nhất như **Singapore `ap-southeast-1`**).
2. Sao chép **Connection String** dạng:
   `postgresql://neondb_owner:xxxx@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`
3. Chạy đồng bộ toàn bộ 11 bảng (và các cột mới nhất trong `schema.prisma`) từ máy của bạn lên Neon (chỉ chạy 1 lần). Khi lấy chuỗi trên Neon cho bước này, hãy dùng bản **Direct** (tắt nút **Connection pooling**, host không có `-pooler`):
   ```powershell
   cd d:\bakery-web\midnight-bakery\backend
   $env:DATABASE_URL="postgresql://...chuỗi_kết_nối_Direct_Neon..."
   npx prisma db push
   ```
   *(Lưu ý: dùng `npx prisma db push` thay vì `npx prisma migrate deploy` vì thư mục `migrations/` cũ thiếu các cột `adminLiked`, `adminReply`, `adminRepliedAt`, `moderationReason`, `isSimulated`.)*
4. Tạo 1 tài khoản khách bình thường trên web sau khi deploy, sau đó vào **Neon SQL Editor** nâng quyền tài khoản đó thành `ADMIN`:
   ```sql
   UPDATE "User" SET role = 'ADMIN' WHERE email = 'email-admin-cua-ban@gmail.com';
   ```

---

## Bước 2: Deploy AI Server lên Hugging Face Spaces (5 phút, 16 GB RAM Free)

1. Vào [https://huggingface.co/new-space](https://huggingface.co/new-space) → đăng nhập/tạo tài khoản miễn phí.
2. Cấu hình Space:
   - **Space name:** `lh-bakery-ai`
   - **SDK:** chọn **Docker** → chọn mẫu **Blank**
   - **Hardware:** `CPU basic · 2 vCPU · 16 GB · FREE`
   - **Visibility:** `Public` (để Frontend và Backend gọi API không cần token HF)
3. Trong tab **Files** (hoặc git push thẳng thư mục `ai-service/` lên Space repo), tải lên toàn bộ nội dung bên trong thư mục `ai-service/` gồm:
   - `Dockerfile`
   - `requirements.txt`
   - `main.py`
   - `features.py`
   - `data/` (gồm đầy đủ 6 file: `cakes_dataset.csv`, `image_embeddings.npy`, `color_histograms.npy`, `comment_moderator.joblib`, `demand_forecaster.joblib`, `moderation_lexicon.json`)
4. Vào **Settings → Variables and secrets** (tùy chọn):
   - `ALLOWED_ORIGINS` = `https://your-site.vercel.app,http://localhost:5173` (hoặc để trống mặc định `*`).
5. Đợi build xong (~3–5 phút vì image tải sẵn trọng số ResNet50). URL API của bạn sẽ có dạng:
   `https://<username>-lh-bakery-ai.hf.space`
6. Kiểm tra sức khỏe AI Server bằng cách mở trình duyệt:
   `https://<username>-lh-bakery-ai.hf.space/api/ai/health` → trả về `{"status":"OK","loadedCakes":192}` là thành công!

---

## Bước 3: Deploy Backend lên Render.com (5 phút)

1. Vào [https://render.com](https://render.com) → đăng nhập bằng GitHub → **New + → Web Service**.
2. Chọn repo `lh-bakery-ecommerce` của bạn, điền cấu hình:
   - **Root Directory:** `backend`
   - **Runtime:** `Node`
   - **Build Command:** `npm install && npx prisma generate`
   - **Start Command:** `npm start`
   - **Instance Type:** `Free`
3. Thêm các biến môi trường (**Environment Variables**) theo mẫu `backend/.env.example`:
   - `NODE_ENV` = `production`
   - `DATABASE_URL` = *(chuỗi Neon ở Bước 1)*
   - `JWT_SECRET` = *(chuỗi bí mật ngẫu nhiên dài ≥ 32 ký tự)*
   - `JWT_EXPIRES_IN` = `7d`
   - `FRONTEND_URLS` = `https://your-site.vercel.app,http://localhost:5173` *(cập nhật lại đúng domain Vercel sau Bước 4)*
   - `AI_SERVICE_URL` = `https://<username>-lh-bakery-ai.hf.space`
   - `AI_FORECAST_TIMEOUT_MS` = `20000`
   - `AI_MODERATE_TIMEOUT_MS` = `8000`
   - `FIREBASE_SERVICE_ACCOUNT_JSON` = *(copy toàn bộ nội dung file `backend/src/config/firebase-service-account.json` dán vào 1 dòng)*
   - `GMAIL_USER` = *(Gmail gửi OTP của bạn)*
   - `GMAIL_APP_PASSWORD` = *(Mật khẩu ứng dụng 16 ký tự của Gmail)*
4. Bấm **Create Web Service**. Sau khi deploy xong, kiểm tra:
   `https://<ten-service>.onrender.com/api/health` → trả về `{"status":"OK","service":"LH Bakery API"}`.

---

## Bước 4: Deploy Frontend lên Vercel (2 phút)

1. Vào [https://vercel.com](https://vercel.com) → đăng nhập bằng GitHub → **Add New… → Project**.
2. Chọn repo `lh-bakery-ecommerce`, cấu hình:
   - **Root Directory:** `frontend`
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Thêm các biến môi trường (**Environment Variables**) theo mẫu `frontend/.env.example`:
   - `VITE_API_URL` = `https://<ten-service>.onrender.com/api`
   - `VITE_AI_API_URL` = `https://<username>-lh-bakery-ai.hf.space/api/ai`
   - `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID` *(lấy từ `frontend/.env` hiện tại)*
4. Bấm **Deploy**. Vercel sẽ cấp link dạng `https://lh-bakery-xxx.vercel.app`.

---

## Bước 5: Cấu hình hoàn tất sau khi có link Vercel (Rất quan trọng!)

1. **Cập nhật CORS ở Backend (Render):**
   - Vào Render → Environment → sửa `FRONTEND_URLS` thành đúng link Vercel của bạn (ví dụ: `https://lh-bakery-xxx.vercel.app,http://localhost:5173`) rồi **Save & Redeploy**.
2. **Bật đăng nhập Google trên domain Vercel (Firebase Console):**
   - Vào [Firebase Console](https://console.firebase.google.com) → **Authentication → Settings → Authorized domains** → **Add domain** → nhập `lh-bakery-xxx.vercel.app` (không có `https://`). Nếu thiếu bước này, nút "Đăng nhập bằng Google" sẽ báo lỗi `auth/unauthorized-domain`.
3. **Giữ Backend & AI Server luôn thức (tránh ngủ đông miễn phí):**
   - Tạo tài khoản miễn phí trên [https://cron-job.org](https://cron-job.org) hoặc [https://uptimerobot.com](https://uptimerobot.com), tạo 2 lịch ping GET mỗi 14 phút:
     - `https://<ten-service>.onrender.com/api/health`
     - `https://<username>-lh-bakery-ai.hf.space/api/ai/health`
