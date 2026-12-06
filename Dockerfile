FROM python:3.12-alpine
WORKDIR /site
COPY index.html ./
ENV PORT=8080
CMD ["sh", "-c", "exec python -m http.server \"$PORT\" --bind 0.0.0.0"]
