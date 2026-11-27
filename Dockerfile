# ---- Stufe 1: Frontend bauen (React + Vite) ----
FROM node:24-slim AS frontend
WORKDIR /frontend
COPY frontend/package.json frontend/package-lock.json* ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# ---- Stufe 2: Backend (FastAPI) + statisches Frontend ----
FROM python:3.14-slim
WORKDIR /app

COPY --from=ghcr.io/astral-sh/uv:latest /uv /bin/uv

# Python-Abhängigkeiten (ohne Dev-Gruppe)
COPY pyproject.toml uv.lock* ./
RUN uv sync --frozen --no-dev

COPY pdl_lt_dictgraph/ ./pdl_lt_dictgraph/
COPY tools/ ./tools/
COPY seed_graphs/ ./seed_graphs/

# Gebautes Frontend an den von main.py erwarteten Ort
COPY --from=frontend /frontend/dist ./frontend/dist

EXPOSE 8000

# Aller persistente Zustand liegt unter /data — auf dem Server ein Bind-Mount
# auf /wb/data/apps/pdl-lt-dictgraph/ (analog zu pdl-lt-dictconsistency).
# Ohne diesen Mount wäre der Graph-Katalog nach jedem Neustart leer und
# hochgeladene Dateien lägen in der beschreibbaren Container-Schicht.
ENV DICTGRAPH_DATA_DIR=/data
ENV DICTGRAPH_LOCAL_DB_PATH=/data/local.db

CMD ["uv", "run", "uvicorn", "pdl_lt_dictgraph.api.main:app", "--host", "0.0.0.0", "--port", "8000"]
