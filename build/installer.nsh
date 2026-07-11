; Custom NSIS include for Sardi PDF
; Friendly name + PDF file icons in Explorer

!macro customInstall
  WriteRegStr HKCU "Software\Classes\Applications\Sardi PDF.exe" "FriendlyAppName" "Sardi PDF"
  WriteRegStr HKCU "Software\Classes\Applications\Sardi PDF.exe\DefaultIcon" "" '"$INSTDIR\Sardi PDF.ico"'
  WriteRegStr HKCU "Software\Classes\Sardi PDF\DefaultIcon" "" '"$INSTDIR\Sardi PDF.ico"'
  WriteRegStr HKCU "Software\Classes\.pdf\DefaultIcon" "" '"$INSTDIR\Sardi PDF.ico"'
  WriteRegStr HKCU "Software\Classes\Local Settings\Software\Microsoft\Windows\Shell\MuiCache" "$INSTDIR\Sardi PDF.exe.FriendlyAppName" "Sardi PDF"
  WriteRegStr HKCU "Software\Classes\Local Settings\Software\Microsoft\Windows\Shell\MuiCache" "$INSTDIR\Sardi PDF.exe.ApplicationCompany" "Sardi"
!macroend

!macro customUnInstall
  DeleteRegValue HKCU "Software\Classes\Applications\Sardi PDF.exe" "FriendlyAppName"
  DeleteRegKey HKCU "Software\Classes\Applications\Sardi PDF.exe"
  DeleteRegKey HKCU "Software\Classes\.pdf\DefaultIcon"
!macroend
