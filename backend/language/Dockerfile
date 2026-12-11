FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 HF_HOME=/models
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd --create-home --uid 10001 language && mkdir -p /models && chown language /models
COPY app.py transcriber.py ./
USER language
EXPOSE 5001
# One worker keeps one copy of the model in memory; transcriptions can take minutes, so no request timeout.
CMD ["gunicorn", "--workers", "1", "--threads", "4", "--timeout", "0", "--bind", "0.0.0.0:5001", "app:create_app()"]
