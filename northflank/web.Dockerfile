FROM node:22-alpine AS base
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/index.html frontend/vite.config.ts frontend/tsconfig*.json ./
COPY frontend/public ./public
COPY frontend/src ./src

FROM base AS owner
COPY frontend/access/Owner.tsx ./src/main.tsx
RUN sed -i 's|className="ag-brand" href="#home"|className="ag-brand" href="#overview"|' src/App.tsx \
    && npx --no-install vite build --base=/owner/

FROM base AS visitor
COPY frontend/access/guest.mjs frontend/access/GuestReports.tsx ./src/
COPY frontend/access/guest.test.mjs ./src/
COPY frontend/access/landing.mjs frontend/access/guest-build.mjs ./
RUN node landing.mjs && node guest-build.mjs && node src/guest.test.mjs && npx --no-install vite build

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

RUN apt-get update && apt-get install -y --no-install-recommends nginx tini && rm -rf /var/lib/apt/lists/*
COPY --from=visitor /web/dist/ /srv/site/
COPY --from=owner /web/dist/ /srv/site/owner/
COPY frontend/access/signin.html /srv/site/
COPY northflank/nginx.conf /etc/nginx/nginx.conf
COPY northflank/web.py ./
USER appuser
EXPOSE 8080
ENTRYPOINT ["/usr/bin/tini","-g","--"]
CMD ["python","web.py"]
