<!-- #include file="../subsub.asp" -->
<%
If Request.Form("mode") = "save" Then
  Response.Redirect("shin_yoyaku_all.asp?msg=" & Server.URLEncode("保存しました"))
End If
%>
<html><head><title>会議室予約 登録</title></head><body>
<form method="post" action="shin_yoyaku_edit.asp"><input type="hidden" name="mode" value="save"><input type="submit" value="登録"></form>
</body></html>
