<!-- #include file="ChumonData.asp" -->
<%
If Request("mode") = "pdf" Then
  Response.ContentType = "application/pdf"
  Response.AddHeader "Content-Disposition", "attachment; filename=chumon.pdf"
  Response.BinaryWrite GetPdf()
Else
  Response.Write ChumonForm()
End If
%>
