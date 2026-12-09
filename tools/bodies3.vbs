Option Explicit

Dim args, prtPath, logPath, fso, logf
Set args = WScript.Arguments
prtPath = args(0)
logPath = args(1)
Set fso = CreateObject("Scripting.FileSystemObject")
Set logf = fso.CreateTextFile(logPath, True)

Dim swApp, swModel, arr, k, b, v, bb, e1, w1
Set swApp = CreateObject("SldWorks.Application.32")
On Error Resume Next
swApp.CommandInProgress = True
Set swModel = swApp.GetOpenDocumentByName(prtPath)
If swModel Is Nothing Then
    e1 = 0: w1 = 0
    Set swModel = swApp.OpenDoc6(prtPath, 1, 1, "", e1, w1)
End If
Err.Clear
On Error GoTo 0
If swModel Is Nothing Then
    logf.WriteLine "ERR open"
    logf.Close
    WScript.Quit 11
End If
WScript.Sleep 1000

On Error Resume Next
arr = swModel.GetBodies2(0, False)
Err.Clear
On Error GoTo 0
If Not IsArray(arr) Then
    logf.WriteLine "not array"
    logf.Close
    WScript.Quit 12
End If

logf.WriteLine "count " & (UBound(arr) + 1)
For k = 0 To UBound(arr)
    v = arr(k)
    logf.WriteLine "--- " & k & " TypeName=" & TypeName(v) & " IsObject=" & IsObject(v)
    On Error Resume Next
    Set b = v
    logf.WriteLine "   setobj err=" & Err.Number & " nothing=" & (b Is Nothing)
    Err.Clear
    On Error GoTo 0
    If Not b Is Nothing Then
        On Error Resume Next
        logf.WriteLine "   Name=" & b.Name
        logf.WriteLine "   name err=" & Err.Number & " " & Err.Description
        Err.Clear
        logf.WriteLine "   GetName=" & b.GetName
        logf.WriteLine "   getname err=" & Err.Number & " " & Err.Description
        Err.Clear
        bb = b.GetBodyBox
        logf.WriteLine "   box err=" & Err.Number & (IsArray(bb) * 1)
        If IsArray(bb) Then logf.WriteLine "   box=" & Join(bb, ",")
        Err.Clear
        On Error GoTo 0
    End If
Next

On Error Resume Next
swApp.CommandInProgress = False
On Error GoTo 0
logf.WriteLine "done"
logf.Close
WScript.Quit 0
