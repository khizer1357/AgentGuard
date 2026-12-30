FROM python:3.12-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright

WORKDIR /app

COPY requirements.txt .

RUN pip install --no-cache-dir -r requirements.txt

RUN apt-get update \
    && apt-get install -y --no-install-recommends libatomic1 \
    && python -m playwright install --with-deps chromium \
    && chmod -R a+rX /ms-playwright \
    && rm -rf /var/lib/apt/lists/*

RUN useradd --create-home appuser \
    && mkdir -p /app/artifacts/screenshots \
    && chown -R appuser:appuser /app/artifacts

COPY agentguard/*.py ./agentguard/

COPY sql/001_initial_schema.sql sql/002_indexes.sql ./sql/
COPY northflank/private_api.py ./
USER appuser
EXPOSE 8000
CMD ["python","-m","uvicorn","private_api:build","--factory","--host","0.0.0.0","--port","8000","--workers","1","--no-proxy-headers","--no-access-log"]
