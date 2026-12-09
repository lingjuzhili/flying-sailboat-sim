Option Explicit

' Inspect a SolidWorks part: body names, feature names, boxes, mass props,
' then export STL + STEP + isometric BMP.
' usage: cscript //nologo inspect_part.vbs <prt> <outStl> <outStep> <outBmp> <log>

Dim args
Set args = WScript.Arguments
If args.Count < 5 Then
    WScript.Echo "usage: inspect_part.vbs prt outStl outStep outBmp log"
    WScript.Quit 1
End If

Dim prtPath, outStl, outStep, outBmp, logPath
prtPath = args(0)
outStl = args(1)
outStep = args(2)
outBmp = args(3)
logPath = args(4)

Dim fso, logf
Set fso = CreateObject("Scripting.FileSystemObject")
Set logf = fso.CreateTextFile(logPath, True)

Sub W(s)
    logf.WriteLine s
    WScript.Echo s
End Sub

W "start " & Now
W "part " & prtPath

Dim swApp
Dim progIds: progIds = Array("SldWorks.Application.32", "SldWorks.Application.31", "SldWorks.Application.30", "SldWorks.Application")
Dim i, ok
ok = False
For i = 0 To UBound(progIds)
    On Error Resume Next
    Set swApp = CreateObject(progIds(i))
    If Err.Number = 0 And Not swApp Is Nothing Then
        ok = True
        W "launched " & progIds(i)
        Err.Clear
        On Error GoTo 0
        Exit For
    End If
    Err.Clear
    On Error GoTo 0
Next
If Not ok Then
    W "ERR cannot launch SolidWorks"
    logf.Close
    WScript.Quit 10
End If

On Error Resume Next
swApp.Visible = True
swApp.CommandInProgress = True
Err.Clear
On Error GoTo 0

WScript.Sleep 4000

Dim swModel, errs, warns
errs = 0: warns = 0
On Error Resume Next
Set swModel = swApp.OpenDoc6(prtPath, 1, 1, "", errs, warns)
If Err.Number <> 0 Then
    W "OpenDoc6 err " & Err.Number & " " & Err.Description
    Err.Clear
End If
On Error GoTo 0
If swModel Is Nothing Then
    W "ERR open failed errs=" & errs & " warns=" & warns
    logf.Close
    WScript.Quit 11
End If
W "opened " & swModel.GetTitle & " errs=" & errs & " warns=" & warns
WScript.Sleep 2000

' ---------- configuration / bodies ----------
Dim partDoc, bodies, body, n, k
Set partDoc = swModel
Dim cfgName
cfgName = partDoc.ConfigurationManager.ActiveConfiguration.Name
W "activeConfig " & cfgName

Dim bodyCount
bodyCount = partDoc.GetBodyCount
W "GetBodyCount " & bodyCount

Set bodies = partDoc.GetBodies2(0, False)   ' 0 = swAllBodies
If Not IsNull(bodies) And IsArray(bodies) Then
    W "bodies(9-cut) " & (UBound(bodies) + 1)
ElseIf IsObject(bodies) Then
    W "bodies object"
Else
    W "bodies null"
End If

Dim idx
idx = 0
On Error Resume Next
For Each body In bodies
    Dim bn, bb, mp
    bn = body.Name
    bb = body.GetBodyBox
    W "BODY[" & idx & "] name=" & bn
    If IsArray(bb) Then
        W "   box " & Join(bb, ", ")
    End If
    mp = body.GetMassProperties(0)
    If IsArray(mp) Then
        W "   massprops " & Join(mp, ", ")
    End If
    idx = idx + 1
    Err.Clear
Next
On Error GoTo 0

' ---------- features ----------
W "---- features ----"
Dim swFeat, cnt
cnt = 0
Set swFeat = swModel.FirstFeature
Do While Not swFeat Is Nothing
    W "F[" & cnt & "] " & swFeat.GetTypeName2 & " | " & swFeat.Name
    Dim subFeat
    Set subFeat = swFeat.GetFirstSubFeature
    Do While Not subFeat Is Nothing
        W "    sub " & subFeat.GetTypeName2 & " | " & subFeat.Name
        Set subFeat = subFeat.GetNextSubFeature
    Loop
    Set swFeat = swFeat.GetNextFeature
    cnt = cnt + 1
    If cnt > 400 Then Exit Do
Loop
W "feature count " & cnt

' ---------- whole part mass properties ----------
On Error Resume Next
Dim mpAll
mpAll = swModel.Extension.GetMassProperties2(1, Nothing, False)
If IsArray(mpAll) Then W "massprops " & Join(mpAll, ", ")
If Err.Number <> 0 Then
    W "massprops err " & Err.Number & " " & Err.Description
    Err.Clear
End If
On Error GoTo 0

' ---------- export ----------
On Error Resume Next
Dim r
swModel.ClearSelection2 True
r = swModel.SaveAs3(outStl, 0, 1)
W "save stl r=" & r & " err=" & Err.Number & " " & Err.Description
Err.Clear
r = swModel.SaveAs3(outStep, 0, 1)
W "save step r=" & r & " err=" & Err.Number & " " & Err.Description
Err.Clear
On Error GoTo 0

' isometric view then bitmap
On Error Resume Next
swModel.ViewZoomtofit2
swModel.ShowNamedView2 "*Isometric", 7
swModel.ViewZoomtofit2
WScript.Sleep 1500
swModel.SaveBMP outBmp, 1600, 1000
If Err.Number <> 0 Then W "bmp err " & Err.Number & " " & Err.Description
Err.Clear
swModel.ShowNamedView2 "*Front", 1
swModel.ViewZoomtofit2
WScript.Sleep 800
swModel.SaveBMP Replace(outBmp, ".bmp", "_front.bmp"), 1600, 1000
swModel.ShowNamedView2 "*Top", 5
swModel.ViewZoomtofit2
WScript.Sleep 800
swModel.SaveBMP Replace(outBmp, ".bmp", "_top.bmp"), 1600, 1000
swModel.ShowNamedView2 "*Right", 3
swModel.ViewZoomtofit2
WScript.Sleep 800
swModel.SaveBMP Replace(outBmp, ".bmp", "_right.bmp"), 1600, 1000
Err.Clear
On Error GoTo 0

W "done " & Now
logf.Close
WScript.Quit 0
