<%@ Language=VBScript %>
<%
If Request.Form("uid") <> "" Then
  Session("uid") = Request.Form("uid")
  Response.Redirect "wf_main.asp"
End If
%>
<html><head><title>AMPD ログオン</title></head>
<body>
<form method="post" action="amrd_logon.asp">
  <input type="text" name="uid">
  <input type="submit" value="ログオン">
</form>
</body></html>
