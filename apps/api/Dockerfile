FROM python:3.12-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app
COPY scripts ./scripts

ENV PYTHONPATH=/app
ENV UNIREG_DATA_DIR=/app/data

EXPOSE 8000

CMD ["sh", "-c", "python scripts/ingest_web_r22_cse_curriculum.py && uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
