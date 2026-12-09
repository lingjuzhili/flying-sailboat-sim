Option Explicit

' Inspect a SolidWorks part read-only: body names, features, boxes, mass props,
' then export STL + STEP + view bitmaps. ASCII paths only.
' usage: cscript //nologo inspect2.vbs <prt> <outStl> <outStep> <outBmp> <log>

Dim args
Set args = WScript.Arguments
If args.Count < 5 Then
    WScript.Echo "usage: inspect2.vbs prt outStl outStep outBmp log"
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
End Sub

Function E()
    E = "err " & Err.Number & " " & Err.Description
    Err.Clear
End Function

W "start " & Now
W "part " & prtPath
If Not fso.FileExists(prtPath) Then
    W "ERR file missing"
    logf.Close
    WScript.Quit 2
End If

Dim swApp, progIds, i, launched
progIds = Array("SldWorks.Application.32", "SldWorks.Application.31", "SldWorks.Application.30", "SldWorks.Application")
launched = False
For i = 0 To UBound(progIds)
    On Error Resume Next
    Set swApp = CreateObject(progIds(i))
    If Err.Number = 0 And Not swApp Is Nothing Then
        launched = True
        W "app " & progIds(i)
        Err.Clear
        On Error GoTo 0
        Exit For
    End If
    Err.Clear
    On Error GoTo 0
Next
If Not launched Then
    W "ERR no SolidWorks"
    logf.Close
    WScript.Quit 10
End If

On Error Resume Next
swApp.Visible = True
W "visible " & E()
swApp.CommandInProgress = True
W "cip " & E()
On Error GoTo 0
WScript.Sleep 3000

' already open?
Dim swModel
Set swModel = Nothing
On Error Resume Next
Set swModel = swApp.GetOpenDocumentByName(prtPath)
W "GetOpenDocumentByName " & E()
On Error GoTo 0

If swModel Is Nothing Then
    Dim errs, warns
    errs = 0: warns = 0
    On Error Resume Next
    Set swModel = swApp.OpenDoc6(prtPath, 1, 1, "", errs, warns)
    W "OpenDoc6 " & E() & " errs=" & errs & " warns=" & warns
    If swModel Is Nothing Then
        Set swModel = swApp.OpenDoc(prtPath, 1)
        W "OpenDoc fallback " & E()
    End If
    On Error GoTo 0
End If

If swModel Is Nothing Then
    W "ERR cannot open"
    On Error Resume Next
    swApp.CommandInProgress = False
    On Error GoTo 0
    logf.Close
    WScript.Quit 11
End If

On Error Resume Next
W "title " & swModel.GetTitle & " path " & swModel.GetPathName
On Error GoTo 0
WScript.Sleep 1500

Dim partDoc
Set partDoc = swModel

' ---------- bodies ----------
On Error Resume Next
W "GetBodyCount " & partDoc.GetBodyCount & " " & E()
Dim bodies, body, idx
Set bodies = partDoc.GetBodies2(0, False)
W "GetBodies2 " & E()
idx = 0
If IsArray(bodies) Then
    W "body array " & (UBound(bodies) + 1)
    For Each body In bodies
        Dim bn, bb
        bn = body.Name
        W "BODY[" & idx & "] name=" & bn
        bb = body.GetBodyBox
        If IsArray(bb) Then W "   box " & Join(bb, ",")
        idx = idx + 1
    Next
ElseIf Not bodies Is Nothing Then
    W "bodies is not an array; trying enumeration"
End If
On Error GoTo 0

' ---------- features ----------
W "---- features ----"
Dim swFeat, cnt
cnt = 0
On Error Resume Next
Set swFeat = swModel.FirstFeature
Do While Not swFeat Is Nothing
    W "F " & swFeat.GetTypeName2 & " | " & swFeat.Name
    Set swFeat = swFeat.GetNextFeature
    cnt = cnt + 1
    If cnt > 500 Then Exit Do
Loop
W "features " & cnt & " " & E()
On Error GoTo 0

' ---------- mass ----------
On Error Resume Next
Dim mp
mp = swModel.Extension.GetMassProperties2(1, Nothing, False)
If IsArray(mp) Then W "massprops " & Join(mp, ",")
W "mass " & E()
On Error GoTo 0

' ---------- export ----------
On Error Resume Next
swModel.ClearSelection2 True
Dim r
r = swModel.SaveAs3(outStl, 0, 1)
W "stl r=" & r & " " & E()
r = swModel.SaveAs3(outStep, 0, 1)
W "step r=" & r & " " & E()
On Error GoTo 0

On Error Resume Next
swModel.ShowNamedView2 "*Isometric", 7
swModel.ViewZoomtofit2
WScript.Sleep 1200
swModel.SaveBMP outBmp, 1600, 1000
W "bmp iso " & E()
swModel.ShowNamedView2 "*Top", 5
swModel.ViewZoomtofit2
WScript.Sleep 800
swModel.SaveBMP Replace(outBmp, ".bmp", "_top.bmp"), 1600, 1000
W "bmp top " & E()
swModel.ShowNamedView2 "*Front", 1
swModel.ViewZoomtofit2
WScript.Sleep 800
swModel.SaveBMP Replace(outBmp, ".bmp", "_front.bmp"), 1600, 1000
W "bmp front " & E()
swModel.ShowNamedView2 "*Right", 3
swModel.ViewZoomtofit2
WScript.Sleep 800
swModel.SaveBMP Replace(outBmp, ".bmp", "_right.bmp"), 1600, 1000
W "bmp right " & E()
On Error GoTo 0

On Error Resume Next
swApp.CommandInProgress = False
On Error GoTo 0
W "done " & Now
logf.Close
WScript.Quit 0
