Option Explicit

' List the bodies of a part with name, box and volume estimate. ASCII paths.
' usage: cscript //nologo bodies.vbs <prt> <log>

Dim args
Set args = WScript.Arguments
If args.Count < 2 Then
    WScript.Echo "usage: bodies.vbs prt log"
    WScript.Quit 1
End If

Dim prtPath, logPath
prtPath = args(0)
logPath = args(1)

Dim fso, logf
Set fso = CreateObject("Scripting.FileSystemObject")
Set logf = fso.CreateTextFile(logPath, True)

Sub W(s)
    logf.WriteLine s
End Sub

Dim swApp, progIds, i, launched
progIds = Array("SldWorks.Application.32", "SldWorks.Application.31", "SldWorks.Application.30", "SldWorks.Application")
launched = False
For i = 0 To UBound(progIds)
    On Error Resume Next
    Set swApp = CreateObject(progIds(i))
    If Err.Number = 0 And Not swApp Is Nothing Then
        launched = True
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
swApp.CommandInProgress = True
On Error GoTo 0
WScript.Sleep 2000

Dim swModel
Set swModel = Nothing
On Error Resume Next
Set swModel = swApp.GetOpenDocumentByName(prtPath)
If swModel Is Nothing Then
    Dim e1, w1
    e1 = 0: w1 = 0
    Set swModel = swApp.OpenDoc6(prtPath, 1, 1, "", e1, w1)
    If swModel Is Nothing Then Set swModel = swApp.OpenDoc(prtPath, 1)
End If
On Error GoTo 0
If swModel Is Nothing Then
    W "ERR open"
    logf.Close
    WScript.Quit 11
End If

Dim bodies, n, k
Dim arr
On Error Resume Next
arr = swModel.GetBodies2(0, False)   ' no Set: GetBodies2 returns a Variant array
W "GetBodies2 err=" & Err.Number & " " & Err.Description
Err.Clear
On Error GoTo 0

If IsArray(arr) Then
    W "count " & (UBound(arr) + 1)
    For k = 0 To UBound(arr)
        Dim b, bn, bb, mp
        Set b = arr(k)
        On Error Resume Next
        bn = b.Name
        W "BODY[" & k & "] " & bn
        bb = b.GetBodyBox
        If IsArray(bb) Then W "  box " & Join(bb, ",")
        mp = b.GetMassProperties(0)
        If IsArray(mp) Then W "  mp " & Join(mp, ",")
        Err.Clear
        On Error GoTo 0
    Next
Else
    W "not an array"
End If

' also try the solid body folder names
Dim feat, sub
On Error Resume Next
Set feat = swModel.FirstFeature
Do While Not feat Is Nothing
    If feat.GetTypeName2 = "SolidBodyFolder" Or feat.GetTypeName2 = "SurfaceBodyFolder" Then
        W "folder " & feat.GetTypeName2 & " | " & feat.Name
        Set sub = feat.GetFirstSubFeature
        Do While Not sub Is Nothing
            W "   body " & sub.GetTypeName2 & " | " & sub.Name
            Set sub = sub.GetNextSubFeature
        Loop
    End If
    Set feat = feat.GetNextFeature
Loop
Err.Clear
On Error GoTo 0

On Error Resume Next
swApp.CommandInProgress = False
On Error GoTo 0
W "done"
logf.Close
WScript.Quit 0
