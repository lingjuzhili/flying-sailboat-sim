/*
  Reduce 测试模型2.obj inside 3ds Max (batch) to ~50k triangles, export OBJ.

  Property names confirmed on this install:
    MultiRes:      #vertexCount, #VertexPercent, #reqGenerate (Generate button)
    ProOptimizer:  #Calculate, #VertexPercent, #OptimizationMode (Optimize toggle)

  Run: 3dsmaxbatch.exe "max_reduce.ms"
*/
(
  local inPath  = @"F:\飞行帆船\dsh工作区\模拟器\测试模型2.obj"
  local outPath = @"C:\Users\24747\AppData\Local\Temp\fsbsim\model2_reduced.obj"
  local logPath = @"C:\Users\24747\AppData\Local\Temp\fsbsim\reduce_log.txt"
  local targetFaces = 50000
  local targetVerts = 26000

  fn say msg = (
    local f = openFile logPath mode:"a"
    format "%\n" msg to:f
    close f
  )

  deleteFile logPath
  say ("start " + (localtime as string))

  resetMaxFile #noPrompt
  local ok = importFile inPath #noPrompt using:ObjImp
  say ("import: " + (ok as string))

  local geos = for o in objects where superclassof o == GeometryClass collect o
  say ("geometry objects: " + (geos.count as string))
  if geos.count == 0 then ( say "ERROR nothing imported"; return false )

  local main = geos[1]
  convertTo main Editable_Poly
  for i = 2 to geos.count do ( polyop.attach main geos[i] )
  local facesBefore = polyop.getNumFaces main
  local vertsBefore = polyop.getNumVerts main
  say ("before: verts=" + (vertsBefore as string) + " faces=" + (facesBefore as string))

  local reduced = false

  -- ---- MultiRes ----
  try (
    local mr = MultiRes()
    addModifier main mr
    mr.reqGenerate = true
    mr.vertexCount = targetVerts
    say ("MultiRes requested verts=" + (mr.vertexCount as string))
    convertTo main Editable_Poly
    local f2 = polyop.getNumFaces main
    local v2 = polyop.getNumVerts main
    say ("MultiRes result: verts=" + (v2 as string) + " faces=" + (f2 as string))
    if f2 < facesBefore * 0.8 then reduced = true
  ) catch ( say ("MultiRes failed: " + (getCurrentException())) )

  -- ---- ProOptimizer fallback ----
  if not reduced then (
    say "falling back to ProOptimizer"
    try (
      local po = ProOptimizer()
      addModifier main po
      po.Calculate = true
      local percent = (100.0 * targetVerts / vertsBefore)
      if percent < 0.2 then percent = 0.2
      po.VertexPercent = percent
      try ( po.OptimizationMode = 1 ) catch ( say "OptimizationMode not settable" )
      say ("ProOptimizer percent=" + (percent as string))
      convertTo main Editable_Poly
      say ("ProOptimizer result: verts=" + (polyop.getNumVerts main as string) + " faces=" + (polyop.getNumFaces main as string))
    ) catch ( say ("ProOptimizer failed: " + (getCurrentException())) )
  )

  local facesAfter = polyop.getNumFaces main
  local vertsAfter = polyop.getNumVerts main
  say ("after: verts=" + (vertsAfter as string) + " faces=" + (facesAfter as string))

  select main
  local expOk = exportFile outPath #noPrompt selectedOnly:true using:ObjExp
  say ("export: " + (expOk as string))
  say ("done " + (localtime as string))
  true
)
