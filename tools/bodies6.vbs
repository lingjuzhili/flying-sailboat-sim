Option Explicit

Dim args, prtPath, logPath, fso, logf
Set args = WScript.Arguments
prtPath = args(0)
logPath = args(1)
Set fso = CreateObject("Scripting.FileSystemObject")
Set logf = fso.CreateTextFile(logPath, True)

Dim swApp, swModel, arr, e1, w1, k, ell
Set swApp = CreateObject("SldWorks.Application.32")
On Error Resume Next
swApp.CommandInProgress = True
Set swModel = swApp.OpenDoc(prtPath, 1)
Err.Clear
On Error GoTo 0
If swModel Is Nothing Then
    logf.WriteLine "ERR open"
    logf.Close
    WScript.Quit 11
End If
WScript.Sleep 800

On Error Resume Next
arr = swModel.GetBodies2(0, False)
Err.Clear
On Error GoTo 0
If Not IsArray(arr) Then
    logf.WriteLine "not array: " & TypeName(arr)
    logf.Close
    WScript.Quit 12
End If

logf.WriteLine "ubound " & UBound(arr)
For k = 0 To UBound(arr)
    logf.WriteLine "== " & k
    logf.WriteLine "  TypeName=" & TypeName(arr(k))
    logf.WriteLine "  IsArray=" & IsArray(arr(k))
    logf.WriteLine "  IsObject=" & IsObject(arr(k))
    If IsArray(arr(k)) Then
        On Error Resume Next
        ell = UBound(arr(k))
        logf.WriteLine "  inner ubound=" & ell
        logf.WriteLine "  inner0 typename=" & TypeName(arr(k)(0))
        logf.WriteLine "  inner0 name=" & arr(k)(0).Name
        logf.WriteLine "  inner0 err=" & Err.Number & " " & Err.Description
        Err.Clear
        On Error GoTo 0
    Else
        On Error Resume Next
        logf.WriteLine "  name=" & arr(k).Name
        logf.WriteLine "  err=" & Err.Number & " " & Err.Description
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
