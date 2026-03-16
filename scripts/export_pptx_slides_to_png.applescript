on run argv
  if (count of argv) < 2 then
    error "Usage: osascript export_pptx_slides_to_png.applescript <pptxPath> <outDir>"
  end if

  set pptxPath to item 1 of argv
  set outDir to item 2 of argv

  set pptxFile to POSIX file pptxPath
  set outFolder to POSIX file outDir

  tell application "Microsoft PowerPoint"
    activate
    set pres to open pptxFile
    try
      -- PowerPoint exports one PNG per slide into the folder.
      save pres in outFolder as save as PNG
    on error errMsg number errNum
      close pres saving no
      error errMsg number errNum
    end try
    close pres saving no
  end tell
end run

