<%
Dim backUrl
backUrl = "chumonsho_top.asp"
If Request.Form("save") <> "" Then
  Response.Redirect(backUrl & "?saved=1")
End If
%>
<html><head><title>注文書</title></head><body>
<form method="post"><input type="submit" name="save" value="保存"></form>
</body></html>
