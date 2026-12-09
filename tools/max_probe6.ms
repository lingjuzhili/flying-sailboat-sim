(
  local logPath = @"C:\Users\24747\AppData\Local\Temp\fsbsim\probe6.txt"
  local f = createFile logPath
  fn say m = ( format "%\n" m to:f; flush f )

  resetMaxFile #noPrompt
  local s = Sphere radius:100 segments:80
  convertTo s Editable_Poly
  say ("start faces=" + (polyop.getNumFaces s as string))

  local r = Remesh()
  say ("remesh props: " + (getPropNames r as string))
  addModifier s r
  try ( r.mode = 1 ) catch ( say ("mode: " + getCurrentException()) )
  try ( r.meshResolution = 20 ) catch ( say ("res: " + getCurrentException()) )
  forceCompleteRedraw()
  convertTo s Editable_Poly
  say ("remesh result faces=" + (polyop.getNumFaces s as string) + " mode=" + (r.mode as string))

  close f
  true
)
