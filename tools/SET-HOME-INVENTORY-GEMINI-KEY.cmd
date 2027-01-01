@echo off
title Bill Layne Insurance - link Gemini API key for Home Inventory AI
cd /d "%TEMP%"
echo.
echo  ============================================================
echo   Link your GEMINI_API_KEY for Home Inventory AI v2
echo.
echo   This saves GEMINI_API_KEY securely as an encrypted secret on
echo   the Cloudflare Pages project "bill-layne-insurance-agency"
echo   and triggers a rebuild so all v2 AI features activate:
echo     - Native Gemini 2.5 Flash video + audio walkthroughs
echo     - Receipt and serial-tag OCR
echo     - Interactive bounding-box photo pins
echo     - Google Search-grounded retail RCV pricing
echo.
echo   Nobody sees the key but you.
echo  ============================================================
echo.
echo   1. Copy your Gemini API key from Google AI Studio (aistudio.google.com).
echo   2. When the prompt below appears, RIGHT-CLICK to paste it.
echo      It stays hidden. That is normal.
echo   3. Press Enter.
echo.
call npx --yes wrangler@4 pages secret put GEMINI_API_KEY --project-name bill-layne-insurance-agency
if errorlevel 1 goto :failed
echo.
echo   Saved. Cloudflare Pages picks up a new secret on the next
echo   build, so a rebuild is being started now...
echo.
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $r='repos/BillLayne/Bill-Layne-Insurance-Agency'; $sha=(gh api ($r+'/git/ref/heads/main') --jq .object.sha); if(-not $sha){exit 1}; $tree=(gh api ($r+'/git/commits/'+$sha) --jq .tree.sha); if(-not $tree){exit 1}; $new=(gh api ($r+'/git/commits') -f 'message=Rebuild the site so Home Inventory AI picks up GEMINI_API_KEY' -f ('tree='+$tree) -f ('parents[]='+$sha) --jq .sha); if(-not $new){exit 1}; gh api -X PATCH ($r+'/git/refs/heads/main') -f ('sha='+$new) --silent; if($LASTEXITCODE -ne 0){exit 1}"
if errorlevel 1 goto :norebuild
echo.
echo  ============================================================
echo   Done. The website is rebuilding (takes about 2-3 minutes).
echo.
echo   Afterwards, check:
echo   https://www.billlayneinsurance.com/api/home-inventory/analyze?health=1
echo   It should show: "mode":"gemini"
echo  ============================================================
echo.
pause
exit /b 0

:norebuild
echo.
echo  ============================================================
echo   The key was saved, but the rebuild could not be started
echo   from here. Trigger a retry deployment in Cloudflare Pages
echo   or ask the agent to rebuild the website.
echo  ============================================================
echo.
pause
exit /b 1

:failed
echo.
echo  ============================================================
echo   The key was NOT saved. Nothing changed.
echo   If it asked you to log in, run this again afterwards.
echo   Otherwise check the error lines above.
echo  ============================================================
echo.
pause
exit /b 1
