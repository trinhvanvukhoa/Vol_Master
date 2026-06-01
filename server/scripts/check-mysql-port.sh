#!/bin/bash
# Kiểm tra port MySQL và gợi ý xử lý xung đột (macOS + XAMPP)
set -e

PORT="${DB_PORT:-3306}"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ENV_FILE="$SCRIPT_DIR/../.env"

if [ -f "$ENV_FILE" ]; then
  # shellcheck disable=SC1090
  source <(grep -E '^DB_PORT=' "$ENV_FILE" | sed 's/^/export /')
  PORT="${DB_PORT:-$PORT}"
fi

echo "══════════════════════════════════════════"
echo "  Kiểm tra MySQL — port $PORT"
echo "══════════════════════════════════════════"
echo ""

if lsof -i ":$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "✅ Port $PORT đang có process lắng nghe (MySQL có thể đã chạy):"
  echo ""
  lsof -i ":$PORT" -sTCP:LISTEN
  echo ""
  echo "Nếu web vẫn lỗi, thử:"
  echo "  cd server && npm run wait:db"
else
  echo "⚠️  Port $PORT TRỐNG — MySQL chưa chạy hoặc dùng port khác."
  echo ""
  if [ -x "/Applications/XAMPP/xamppfiles/xampp" ]; then
    echo "Khởi động MySQL XAMPP:"
    echo "  sudo /Applications/XAMPP/xamppfiles/xampp startmysql"
    echo "  (hoặc mở XAMPP → Start MySQL)"
  else
    echo "Bật MySQL trong XAMPP Control Panel (Applications → XAMPP)."
  fi
fi

echo ""
echo "── Xung đột port thường gặp trên Mac ──"
echo "  • Homebrew MySQL:  brew services stop mysql"
echo "  • MAMP: tắt MySQL trong MAMP hoặc đổi port trong MAMP"
echo "  • Docker:        docker ps  (tắt container mysql nếu không dùng)"
echo ""
echo "Chỉ tắt process lạ trên port $PORT khi chắc không phải XAMPP:"
echo "  lsof -ti :$PORT | xargs kill   # cẩn thận!"
echo "══════════════════════════════════════════"
