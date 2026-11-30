<!-- #include file="../subsub.asp" -->
<html><head><title>AMPD</title>
<script language="JavaScript"><!--
function goPage(u) { parent.main.location.href = u; }
//--></script></head><body>
<h1>申請メニュー</h1>
<a href="chumonsho/chumonsho_top.asp">注文書</a>
<%
Response.Write "<input type=""button"" value=""来客予約"" onclick=""goPage('../yoyaku/raikyaku_all.asp')"">"
%>
</body></html>
