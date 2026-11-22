@echo off
rem Starts the Perfume Compliance Assistant with a small local server (no installation, no admin rights).
rem Use this only if double-clicking PerfumeCompliance.html does not work for you.
title Perfume Compliance Assistant
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1"
