FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /srv/backend
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt && useradd --create-home meal
COPY backend/*.py backend/catalog.json backend/schema.sql backend/review.html ./
COPY frontend/ /srv/frontend/
USER meal
EXPOSE 8000
CMD ["sh","-c","python database.py && exec python -m uvicorn main:app --host 0.0.0.0 --port 8000 --proxy-headers --forwarded-allow-ips '*'"]
