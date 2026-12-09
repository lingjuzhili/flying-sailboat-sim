(
  local logPath = @"C:\Users\24747\AppData\Local\Temp\fsbsim\probe2.txt"
  local f = createFile logPath
  fn say m = ( format "%\n" m to:f )

  resetMaxFile #noPrompt

  -- a test sphere with a known face count
  local s = Sphere radius:100 segments:80
  convertTo s Editable_Poly
  say ("sphere faces=" + (polyop.getNumFaces s as string) + " verts=" + (polyop.getNumVerts s as string))

  -- ---- ProOptimizer on the sphere ----
  local po = ProOptimizer()
  addModifier s po
  po.Calculate = true
  say ("after Calculate: VertexPercent=" + (po.VertexPercent as string) + " vertexCount=" + (po.vertexCount as string))
  po.VertexPercent = 5.0
  say ("after set 5%: VertexPercent=" + (po.VertexPercent as string) + " vertexCount=" + (po.vertexCount as string))
  say ("OptimizationMode=" + (po.OptimizationMode as string))
  try ( po.OptimizationMode = #On; say "set #On ok" ) catch ( say ("#On failed: " + getCurrentException()) )
  say ("OptimizationMode now=" + (po.OptimizationMode as string))
  convertTo s Editable_Poly
  say ("after convertTo: faces=" + (polyop.getNumFaces s as string))

  -- ---- MultiRes on the sphere ----
  resetMaxFile #noPrompt
  local s2 = Sphere radius:100 segments:80
  convertTo s2 Editable_Poly
  local mr = MultiRes()
  addModifier s2 mr
  try ( mr.reqGenerate = true; say "multires generate ok" ) catch ( say ("gen failed: " + getCurrentException()) )
  say ("mr baseVertices=" + (mr.baseVertices as string) + " vertexCount=" + (mr.vertexCount as string))
  try ( mr.vertexCount = 2000; say ("set vertexCount -> " + (mr.vertexCount as string)) ) catch ( say ("set failed: " + getCurrentException()) )
  convertTo s2 Editable_Poly
  say ("multires after convertTo: faces=" + (polyop.getNumFaces s2 as string))

  close f
  true
)
