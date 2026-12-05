#!/data/data/com.termux/files/usr/bin/bash
set -e
APP_DIR="$HOME/aldhiya-store"
cd "$APP_DIR"

REPO_URL="$1"

if [ ! -d ".git" ]; then
  git init
  git branch -M main
  git config user.name "AlDhiya Store"
  git config user.email "store@aldhiya.local"
fi

if [ -n "$REPO_URL" ]; then
  if git remote get-url origin >/dev/null 2>&1; then
    git remote set-url origin "$REPO_URL"
  else
    git remote add origin "$REPO_URL"
  fi
fi

if ! git remote get-url origin >/dev/null 2>&1; then
  echo "❌ يرجى تمرير رابط مستودع GitHub في أول مرة:"
  echo 'bash ~/aldhiya-store/publish_store.sh "https://github.com/USERNAME/aldhiya-store.git"'
  exit 1
fi

NEW_VER="aldhiya-store-pwa-v$(date +%s)"
sed -i "s/aldhiya-store-pwa-v[0-9a-zA-Z_-]*/$NEW_VER/g" "$APP_DIR/sw.js"

node --check "$APP_DIR/sw.js"
python3 -m json.tool "$APP_DIR/manifest.json" >/dev/null
python3 -m json.tool "$APP_DIR/vercel.json" >/dev/null

git add -A
git commit -m "Deploy Al-Dhiya Store ($NEW_VER)" || true
git push -u origin main
echo "✅ تم رفع متجر الضياء بنجاح بكاش: $NEW_VER"
