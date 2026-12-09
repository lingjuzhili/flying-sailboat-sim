Option Explicit

' Body list via the SolidBodyFolder / SurfaceBodyFolder feature tree.
' usage: cscript //nologo bodies2.vbs <prt> <log>

Dim args, prtPath, logPath, fso, logf
Set args = WScript.Arguments
If args.Count < 2 Then
    WScript.Echo "usage: bodies2.vbs prt log"
    WScript.Quit 1
End If
prtPath = args(0)
logPath = args(1)
Set fso = CreateObject("Scripting.FileSystemObject")
Set logf = fso.CreateTextFile(logPath, True)

Dim swApp, progIds, i, launched, swModel, e1, w1
Dim feat, sb, k, n
Dim arr, b, bb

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
    logf.WriteLine "ERR no app"
    logf.Close
    WScript.Quit 10
End If

On Error Resume Next
swApp.CommandInProgress = True
Err.Clear
On Error GoTo 0
WScript.Sleep 2000

Set swModel = Nothing
On Error Resume Next
Set swModel = swApp.GetOpenDocumentByName(prtPath)
Err.Clear
On Error GoTo 0

If swModel Is Nothing Then
    e1 = 0
    w1 = 0
    On Error Resume Next
    Set swModel = swApp.OpenDoc6(prtPath, 1, 1, "", e1, w1)
    Err.Clear
    On Error GoTo 0
End If

If swModel Is Nothing Then
    logf.WriteLine "ERR open"
    logf.Close
    WScript.Quit 11
End If

logf.WriteLine "model " & swModel.GetTitle
WScript.Sleep 1500

' --- body folders ---
On Error Resume Next
Set feat = swModel.FirstFeature
k = 0
Do While Not feat Is Nothing
    If feat.GetTypeName2 = "SolidBodyFolder" Or feat.GetTypeName2 = "SurfaceBodyFolder" Then
        logf.WriteLine "FOLDER " & feat.GetTypeName2 & " | " & feat.Name
        Set sb = feat.GetFirstSubFeature
        n = 0
        Do While Not sb Is Nothing
            logf.WriteLine "  BODY " & n & " | " & sb.Name & " | type=" & sb.GetTypeName2
            Set sb = sb.GetNextSubFeature
            n = n + 1
        Loop
    End If
    Set feat = feat.GetNextFeature
    k = k + 1
    If k > 600 Then Exit Do
Loop
Err.Clear
On Error GoTo 0

' --- body objects ---
On Error Resume Next
arr = swModel.GetBodies2(0, False)
logf.WriteLine "GetBodies2 err=" & Err.Number & " " & Err.Description
Err.Clear
On Error GoTo 0
If IsArray(arr) Then
    logf.WriteLine "array count " & (UBound(arr) + 1)
    For k = 0 To UBound(arr)
        On Error Resume Next
        Set b = arr(k)
        logf.WriteLine "OBJ " & k & " | " & b.Name
        bb = b.GetBodyBox
        If IsArray(bb) Then logf.WriteLine "   box " & Join(bb, ",")
        Err.Clear
        On Error GoTo 0
    Next
End If

On Error Resume Next
swApp.CommandInProgress = False
On Error GoTo 0
logf.WriteLine "done"
logf.Close
WScript.Quit 0
