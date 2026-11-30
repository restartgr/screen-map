<!-- #include file="../subsub.asp" -->
<html><head><title>‰ï‹cŽº—\–ñ ˆê——</title></head><body>
<% Do Until rs.EOF %>
<a href="shin_yoyaku_edit.asp?id=<%=rs("id")%>"><%=rs("room")%></a>
<% rs.MoveNext : Loop %>
<input type="button" value="—\–ñ‚·‚é" onclick="location.href='shin_yoyaku_edit.asp'">
</body></html>
