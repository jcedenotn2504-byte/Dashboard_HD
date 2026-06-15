# syntax=docker/dockerfile:1

FROM node:20-bookworm-slim AS deps

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 make g++ ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci --omit=dev

FROM node:20-bookworm-slim

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        ca-certificates \
        curl \
        gnupg \
        python3 \
        python3-venv \
    && install -d -m 0755 /etc/apt/keyrings \
    && curl -fsSL https://packages.microsoft.com/keys/microsoft.asc \
        | gpg --dearmor -o /etc/apt/keyrings/microsoft.gpg \
    && chmod go+r /etc/apt/keyrings/microsoft.gpg \
    && dpkg_arch="$(dpkg --print-architecture)" \
    && echo "deb [arch=${dpkg_arch} signed-by=/etc/apt/keyrings/microsoft.gpg] https://packages.microsoft.com/debian/12/prod bookworm main" \
        > /etc/apt/sources.list.d/microsoft-prod.list \
    && apt-get update \
    && apt-get install -y --no-install-recommends powershell \
    && python3 -m venv /opt/venv \
    && /opt/venv/bin/pip install --no-cache-dir --upgrade pip \
    && groupadd --system --gid 10001 nodeapp \
    && useradd --system --uid 10001 --gid nodeapp --home-dir /app nodeapp \
    && mkdir -p uploads generated-informes logs data \
    && chown -R nodeapp:nodeapp /app \
    && rm -rf /var/lib/apt/lists/*

COPY requirements-consulta-puertos.txt ./
RUN /opt/venv/bin/pip install --no-cache-dir -r requirements-consulta-puertos.txt

COPY --from=deps --chown=nodeapp:nodeapp /app/node_modules ./node_modules
COPY --chown=nodeapp:nodeapp . .
RUN mkdir -p default-data \
    && cp data/admin_special_tasks.json default-data/admin_special_tasks.json \
    && chown -R nodeapp:nodeapp default-data

ENV NODE_ENV=production \
    PORT=80 \
    PUERTOS_PYTHON_BIN=/opt/venv/bin/python \
    POWERSHELL_BIN=pwsh

USER nodeapp

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD node -e "require('http').get('http://127.0.0.1:'+(process.env.PORT||3000)+'/healthz',res=>process.exit(res.statusCode<500?0:1)).on('error',()=>process.exit(1))"

CMD ["sh", "-c", "cp /app/default-data/admin_special_tasks.json /app/data/admin_special_tasks.json && npm start"]
