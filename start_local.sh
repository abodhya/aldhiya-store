#!/data/data/com.termux/files/usr/bin/bash
cd "$HOME/aldhiya-store" || exit 1
echo "🚀 متجر الضياء يعمل الآن على: http://127.0.0.1:8090"
python3 -m http.server 8090
