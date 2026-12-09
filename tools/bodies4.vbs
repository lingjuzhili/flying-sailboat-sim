Option Explicit

Dim args, prtPath, logPath, fso, logf
Set args = WScript.Arguments
prtPath = args(0)
logPath = args(1)
Set fso = CreateObject("Scripting.FileSystemObject")
Set logf = fso.CreateTextFile(logPath, True)

Dim swApp, swModel, arr, k, v, bb, e1, w1, tn, nm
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
    Set v = arr(k)
    tn = TypeName(v)
    logf.WriteLine "-- " & k & " TypeName=" & tn
    On Error Resume Next
    nm = v.Name
    logf.WriteLine "   name (" & Err.Number & ") " & nm
    Err.Clear
    bb = v.GetBodyBox
    If IsArray(bb) Then
        logf.WriteLine "   box " & Join(bb, ",")
    Else
        logf.WriteLine "   box err " & Err.Number
    End If
    Err.Clear
    On Error GoTo 0
Next

On Error Resume Next
swApp.CommandInProgress = False
On Error GoTo 0
logf.WriteLine "done"
logf.Close
WScript.Quit 0
