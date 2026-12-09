(
  local logPath = @"C:\Users\24747\AppData\Local\Temp\fsbsim\probe3.txt"
  local f = createFile logPath
  fn say m = ( format "%\n" m to:f )

  -- ---- classic Optimize modifier ----
  resetMaxFile #noPrompt
  local s = Sphere radius:100 segments:80
  convertTo s Editable_Mesh
  say ("mesh faces=" + (s.numfaces as string))
  local om = Optimize()
  addModifier s om
  om.faceThresh = 2.0
  om.vertexPercent = 15.0
  om.bias = 0.1
  say ("optimize props: faceThresh=" + (om.faceThresh as string) + " vertexPercent=" + (om.vertexPercent as string))
  convertTo s Editable_Mesh
  say ("optimize result faces=" + (s.numfaces as string))

  -- ---- ProOptimizer with forced redraw ----
  resetMaxFile #noPrompt
  local s2 = Sphere radius:100 segments:80
  convertTo s2 Editable_Poly
  local po = ProOptimizer()
  addModifier s2 po
  po.Calculate = true
  forceCompleteRedraw()
  po.VertexPercent = 5.0
  forceCompleteRedraw()
  say ("proopt after redraw: percent=" + (po.VertexPercent as string) + " count=" + (po.vertexCount as string))
  try ( maxOps.CollapseNodeTo s2 1 true; say "collapse ok" ) catch ( say ("collapse failed: " + getCurrentException()) )
  convertTo s2 Editable_Poly
  say ("proopt result faces=" + (polyop.getNumFaces s2 as string))

  -- ---- MultiRes with viewport update ----
  resetMaxFile #noPrompt
  local s3 = Sphere radius:100 segments:80
  convertTo s3 Editable_Poly
  local mr = MultiRes()
  addModifier s3 mr
  try ( mr.reqGenerate = true ) catch ( say ("gen: " + getCurrentException()) )
  forceCompleteRedraw()
  say ("multires baseVertices=" + (mr.baseVertices as string))
  try ( mr.vertexCount = 2000 ) catch ( say ("vc: " + getCurrentException()) )
  forceCompleteRedraw()
  say ("multires vertexCount=" + (mr.vertexCount as string))
  convertTo s3 Editable_Poly
  say ("multires result faces=" + (polyop.getNumFaces s3 as string))

  close f
  true
)
