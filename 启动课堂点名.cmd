@echo off
chcp 65001 >nul
setlocal
title Classroom Roll Call
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install Node.js 22 or later and try again.
  pause
  exit /b 1
)
node.exe "%~dp0scripts\start-local.mjs"
if errorlevel 1 (
  pause
  exit /b 1
)
