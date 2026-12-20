FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PORT=7860 \
    ML_MODEL_PATH=/app/artifacts/model.joblib \
    ML_METRICS_PATH=/app/artifacts/metrics_final.json \
    LLM_PROVIDER=gemini \
    GEMINI_MODEL=gemini-3.5-flash-lite \
    LLM_TIMEOUT_SECONDS=15.0 \
    PROMPT_VERSION=wa-reminder-v2.0

# Create non-root user required by Hugging Face Spaces
RUN useradd -m -u 1000 user

WORKDIR /app

# Minimal OpenMP runtime required by scikit-learn / xgboost (no C++ build tools, no GGUF bloat)
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgomp1 \
    && rm -rf /var/lib/apt/lists/*

# Install lightweight production dependencies synced 100% with Kaggle training versions
COPY --chown=user:user requirements.txt ./requirements.txt
RUN pip install --upgrade pip && pip install -r requirements.txt

# Copy application code & Kaggle-trained ML artifacts
COPY --chown=user:user app ./app
COPY --chown=user:user ml ./ml
COPY --chown=user:user artifacts ./artifacts

RUN chown -R user:user /app /home/user

USER user

EXPOSE 7860

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "7860"]
