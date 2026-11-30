<!-- #include file="../subsub.asp" -->
<html><head><title>‰ï‹cŽº—\–ñ ˆê——</title>
<script type="text/javascript" src="../lib/yoyaku.js"></script></head><body>
<% Do Until rs.EOF %>
<a href="shin_yoyaku_edit.asp?id=<%=rs("id")%>"><%=rs("room")%></a>
<% rs.MoveNext : Loop %>
<input type="button" value="—\–ñ‚·‚é" onclick="location.href='shin_yoyaku_edit.asp'">
<a href="#" class="cal" id="d1">“ú•t‚ð‘I‚Ô</a>
</body></html>
