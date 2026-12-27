FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 HF_HOME=/models
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd --create-home --uid 10001 language && mkdir -p /models && chown language /models
COPY app.py transcriber.py ./
USER language
# The speech model is part of the image. The free plan's disk is emptied on every restart, so without this the model was
# downloaded again before the first subtitles after each sleep. Render passes WHISPER_MODEL as a build argument.
ARG WHISPER_MODEL=base
RUN python -c "import sys; from faster_whisper import download_model; download_model(sys.argv[1])" "$WHISPER_MODEL"
EXPOSE 5001
# One worker keeps one copy of the model in memory; transcriptions can take minutes, so no request timeout.
# Hosts such as Render choose the port through $PORT; 5001 otherwise.
CMD ["sh", "-c", "exec gunicorn --workers 1 --threads 4 --timeout 0 --bind 0.0.0.0:${PORT:-5001} 'app:create_app()'"]
