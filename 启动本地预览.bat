@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在启动 SVG 表情包工坊本地服务 (http://localhost:8090/) ...
start "" http://localhost:8090/
python -m http.server 8090
pause
