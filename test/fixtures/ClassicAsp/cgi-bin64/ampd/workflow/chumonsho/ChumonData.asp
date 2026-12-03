<%
Function ChumonForm()
  Dim ret
  ret = ret & "<html><head><title>注文書</title>" & vbCrLf
  ret = ret & "<script src=""SetChumonSubWin_Call.js""></script></head><body>" & vbCrLf
  ret = ret & "<form name=""frm"" method=""post"" action="""">" & vbCrLf
  ret = ret & "<input type=""button"" value=""注文先を選ぶ"" onclick=""setChumonsaki('frm')"">" & vbCrLf
  ret = ret & "</form></body></html>"
  ChumonForm = ret
End Function
Function GetPdf()
  GetPdf = ""
End Function
%>
