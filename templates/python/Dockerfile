FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY wrapper.py .
COPY function/ ./function/
RUN if [ -f function/requirements.txt ]; then pip install --no-cache-dir -r function/requirements.txt; fi
EXPOSE 8080
CMD ["python", "wrapper.py"]
