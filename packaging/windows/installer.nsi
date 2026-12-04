Unicode true
RequestExecutionLevel user
SetCompressor /SOLID zlib
Name "TeXloom"
OutFile "${OUTPUT}"
InstallDir "$LOCALAPPDATA\Programs\TeXloom"
InstallDirRegKey HKCU "Software\TeXloom" "InstallDir"
VIProductVersion "${FILE_VERSION}"
VIAddVersionKey "ProductName" "TeXloom"
VIAddVersionKey "FileDescription" "TeXloom Windows Setup"
VIAddVersionKey "FileVersion" "${APP_VERSION}"
VIAddVersionKey "LegalCopyright" "TeXloom contributors"

!include "MUI2.nsh"
!include "x64.nsh"
!define MUI_ICON "${STAGE}\TeXloom.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\TeXloom.exe"
!define MUI_FINISHPAGE_RUN_TEXT "TeXloom"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"
!insertmacro MUI_LANGUAGE "English"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "TeXloom requires 64-bit Windows."
    Abort
  ${EndIf}
FunctionEnd

Section
  IfFileExists "$INSTDIR\TeXloom.exe" 0 copy
    ExecWait '"$INSTDIR\TeXloom.exe" --stop' $0
    StrCmp $0 0 copy
    MessageBox MB_ICONSTOP "Close TeXloom before installing this update."
    Abort
  copy:
  SetOutPath "$INSTDIR"
  File /r /x TeXloom.ico "${STAGE}\*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "Software\TeXloom" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\TeXloom" "DisplayName" "TeXloom"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\TeXloom" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\TeXloom" "DisplayIcon" "$INSTDIR\TeXloom.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\TeXloom" "UninstallString" '$\"$INSTDIR\Uninstall.exe$\"'
  CreateShortCut "$SMPROGRAMS\TeXloom.lnk" "$INSTDIR\TeXloom.exe"
  CreateShortCut "$DESKTOP\TeXloom.lnk" "$INSTDIR\TeXloom.exe"
SectionEnd

Section "Uninstall"
  ExecWait '"$INSTDIR\TeXloom.exe" --stop' $0
  StrCmp $0 0 remove
  MessageBox MB_ICONSTOP "Close TeXloom before uninstalling."
  Abort
  remove:
  Delete "$SMPROGRAMS\TeXloom.lnk"
  Delete "$DESKTOP\TeXloom.lnk"
  Delete "$INSTDIR\TeXloom.exe"
  Delete "$INSTDIR\Uninstall.exe"
  Delete "$INSTDIR\package.json"
  Delete "$INSTDIR\package-lock.json"
  Delete "$INSTDIR\LICENSE"
  Delete "$INSTDIR\THIRD_PARTY_NOTICES.md"
  RMDir /r "$INSTDIR\dist"
  RMDir /r "$INSTDIR\licenses"
  RMDir /r "$INSTDIR\node_modules"
  RMDir /r "$INSTDIR\runtime"
  RMDir /r "$INSTDIR\server"
  RMDir /r "$INSTDIR\shared"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "Software\TeXloom"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\TeXloom"
SectionEnd
