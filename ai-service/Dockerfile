# Dockerfile tối ưu cho Hugging Face Spaces (16GB RAM miễn phí) / Render / Railway
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    TORCH_HOME=/app/.cache/torch \
    PORT=7860

WORKDIR /app

# Cài thư viện hệ thống tối thiểu cho Pillow
RUN apt-get update && apt-get install -y --no-install-recommends \
    libjpeg62-turbo-dev \
    zlib1g-dev \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Tải sẵn trọng số ResNet50 vào image để khi chạy không bị timeout cold-start
RUN python -c "from torchvision import models; models.resnet50(weights=models.ResNet50_Weights.DEFAULT)"

COPY . .

EXPOSE 7860

CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-7860} --workers 1"]
