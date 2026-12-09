/*
  Import 重拓扑2.fbx into 3ds Max (batch), log every object and export each
  one to its own OBJ so the simulator packer can treat them as separate parts.

  Run: 3dsmaxbatch.exe "max_fbx_split.ms"
*/
(
  local inPath  = @"F:\飞行帆船\dsh工作区\模拟器\重拓扑2.fbx"
  local outDir  = @"C:\Users\24747\AppData\Local\Temp\fsbsim\parts2"
  local logPath = @"C:\Users\24747\AppData\Local\Temp\fsbsim\fbx_log.txt"

  fn say m = (
    local f = openFile logPath mode:"a"
    format "%\n" m to:f
    close f
  )

  deleteFile logPath
  makeDir outDir
  say ("start " + (localtime as string))

  resetMaxFile #noPrompt
  local ok = importFile inPath #noPrompt
  say ("import: " + (ok as string))
  say ("objects in scene: " + (objects.count as string))

  local geos = for o in objects where superclassof o == GeometryClass collect o
  say ("geometry objects: " + (geos.count as string))

  local i = 0
  for o in geos do (
    local bb = undefined
    local bmin = [0,0,0]
    local bmax = [0,0,0]
    try (
      bmin = o.min
      bmax = o.max
    ) catch ( say ("bbox failed for " + o.name) )
    local fcount = 0
    try ( fcount = (if classof o == Editable_Poly then polyop.getNumFaces o else o.numfaces) ) catch ( fcount = -1 )
    say ("OBJ " + (i as string) + " name=" + o.name + " faces=" + (fcount as string) +
         " min=[" + (bmin.x as string) + "," + (bmin.y as string) + "," + (bmin.z as string) + "]" +
         " max=[" + (bmax.x as string) + "," + (bmax.y as string) + "," + (bmax.z as string) + "]")

    select o
    local outPath = outDir + "\\part" + (i as string) + ".obj"
    local e = exportFile outPath #noPrompt selectedOnly:true using:ObjExp
    say ("  export " + outPath + " -> " + (e as string))
    i = i + 1
  )

  say ("done " + (localtime as string))
  true
)
