FROM python:3.11-slim

WORKDIR /

RUN apt-get update && apt-get install -y \
    build-essential \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

# Create backend directory
RUN mkdir -p /backend

# Add non-root user
RUN useradd -m appuser && chown -R appuser:appuser /backend

COPY pyproject.toml /backend/

# Install dependencies
RUN pip install --no-cache-dir /backend/

COPY . /backend/
# Create the upload directory before a named volume is mounted over it, so the
# volume inherits appuser ownership and the non-root process can write to it.
RUN mkdir -p /backend/uploads && chown -R appuser:appuser /backend

USER appuser

ENV PYTHONPATH=/

CMD ["uvicorn", "backend.app.main:app", "--host", "0.0.0.0", "--port", "8000"]
