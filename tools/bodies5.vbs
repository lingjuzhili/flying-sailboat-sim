Option Explicit

Dim args, prtPath, logPath, fso, logf
Set args = WScript.Arguments
prtPath = args(0)
logPath = args(1)
Set fso = CreateObject("Scripting.FileSystemObject")
Set logf = fso.CreateTextFile(logPath, True)

Dim swApp, swModel, arr, b, bb, e1, w1, k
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
WScript.Sleep 800

logf.WriteLine "model " & swModel.GetTitle

On Error Resume Next
arr = swModel.GetBodies2(0, False)
logf.WriteLine "get arr err=" & Err.Number & " type=" & TypeName(arr) & " el0=" & TypeName(arr(0))
Err.Clear
On Error GoTo 0

If IsArray(arr) Then
    logf.WriteLine "array " & (UBound(arr) + 1)
Else
    logf.WriteLine "not array: " & TypeName(arr)
End If

k = 0
On Error Resume Next
Dim kk: For kk = 0 To UBound(arr)
    logf.WriteLine "[" & k & "] name=" & arr(k).Name
    bb = arr(kk).GetBodyBox
    If IsArray(bb) Then logf.WriteLine "    box " & Join(bb, ",")
    Err.Clear
    
Next
On Error GoTo 0

On Error Resume Next
swApp.CommandInProgress = False
On Error GoTo 0
logf.WriteLine "done"
logf.Close
WScript.Quit 0
