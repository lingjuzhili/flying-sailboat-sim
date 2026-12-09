(
  local logPath = @"C:\Users\24747\AppData\Local\Temp\fsbsim\props.txt"
  local f = createFile logPath
  local po = ProOptimizer()
  local mr = MultiRes()
  format "--- ProOptimizer props ---\n" to:f
  format "%\n" (getPropNames po) to:f
  format "--- MultiRes props ---\n" to:f
  format "%\n" (getPropNames mr) to:f
  format "--- ProOptimizer param names ---\n" to:f
  format "%\n" (getPropNames po params:true) to:f
  format "--- MultiRes param names ---\n" to:f
  format "%\n" (getPropNames mr params:true) to:f
  close f
  true
)
