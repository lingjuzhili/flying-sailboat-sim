(
  local logPath = @"C:\Users\24747\AppData\Local\Temp\fsbsim\probe5.txt"
  local f = createFile logPath
  fn say m = ( format "%\n" m to:f; flush f )

  say ("start " + (localtime as string))
  resetMaxFile #noPrompt
  local s2 = Sphere radius:100 segments:80
  convertTo s2 Editable_Poly
  say ("start faces=" + (polyop.getNumFaces s2 as string))

  local po = ProOptimizer()
  addModifier s2 po
  po.Calculate = true
  say ("after calculate: count=" + (po.vertexCount as string))
  po.VertexPercent = 5.0
  say ("after percent: count=" + (po.vertexCount as string))
  convertTo s2 Editable_Poly
  say ("proopt result faces=" + (polyop.getNumFaces s2 as string))

  resetMaxFile #noPrompt
  local s3 = Sphere radius:100 segments:80
  convertTo s3 Editable_Poly
  local mr = MultiRes()
  addModifier s3 mr
  mr.reqGenerate = true
  say ("multires base=" + (mr.baseVertices as string))
  mr.vertexCount = 2000
  say ("multires vc=" + (mr.vertexCount as string))
  convertTo s3 Editable_Poly
  say ("multires result faces=" + (polyop.getNumFaces s3 as string))

  close f
  quitMAX #noPrompt
)
