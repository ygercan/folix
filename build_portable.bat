@echo off
echo ==============================================
echo PDF Master - Portable .EXE Paketi Uretiliyor
echo ==============================================
call npm run dist:portable
echo.
echo Islem tamamlandi! Uretilen portable .exe 'release' klasorunde.
pause
