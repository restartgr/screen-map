<!-- #include file="../subsub.asp" -->
<html><head><title>受信箱</title></head><body>
<%
Dim i
For i = 1 To 3
  Response.Write "<a href=""wf_main.asp"">メインへ戻る</a>"
Next
%>
<form method="post" action="chumonsho/chumonsho.asp">
  <input type="hidden" name="id" value="<%= i %>">
  <input type="submit" value="注文書を開く">
</form>
</body></html>
