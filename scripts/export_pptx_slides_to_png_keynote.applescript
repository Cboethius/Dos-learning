on run argv
  if (count of argv) < 2 then
    error "Usage: osascript export_pptx_slides_to_png_keynote.applescript <pptxPath> <outDir>"
  end if

  set pptxPath to item 1 of argv
  set outDir to item 2 of argv

  set pptxFile to POSIX file pptxPath as alias
  set outFolder to POSIX file outDir as alias

  tell application "Keynote"
    activate
    set doc to open pptxFile
    try
      -- Exports one image per slide into the output folder.
      export doc to outFolder as slide images
    on error errMsg number errNum
      close doc saving no
      error errMsg number errNum
    end try
    close doc saving no
  end tell
end run

