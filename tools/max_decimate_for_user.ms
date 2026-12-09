/*
  在你自己打开的 3ds Max 里跑：把当前选中的模型减到约 5 万面并导出。

  用法：
    1. 在 Max 里选中那个模型（测试模型2）
    2. 按 F11 打开 MAXScript 侦听器，粘下面这段，回车
       （或者 File > Scripting > Run Script 选这个文件）

  为什么需要你点一下：ProOptimizer / MultiRes 的 Calculate / Generate 需要
  视口求值，我用 3dsmaxbatch 和 3dsmax -U MAXScript 两种无界面方式都试过，
  它们的 vertexCount 始终是 0、面数不变，所以只能在你这个有界面的会话里跑。
*/

(
  local outPath = @"F:\飞行帆船\dsh工作区\模拟器\测试模型2_low.obj"
  local targetVerts = 26000

  local o = selection[1]
  if o == undefined then (
    messagebox "先在场景里选中模型，再运行这段脚本"
    return false
  )

  convertTo o Editable_Poly
  local f0 = polyop.getNumFaces o
  local v0 = polyop.getNumVerts o
  format "减面前：顶点 % 面 %\n" v0 f0

  local po = ProOptimizer()
  addModifier o po
  po.Calculate = true
  po.VertexPercent = (100.0 * targetVerts / v0)
  po.OptimizationMode = 1
  maxOps.CollapseNodeTo o 1 true

  local f1 = polyop.getNumFaces o
  local v1 = polyop.getNumVerts o
  format "减面后：顶点 % 面 %\n" v1 f1

  select o
  exportFile outPath #noPrompt selectedOnly:true using:ObjExp
  messagebox ("完成：" + (f0 as string) + " -> " + (f1 as string) + " 面\n已导出：\n" + outPath)
  true
)
