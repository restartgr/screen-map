<%@ Language=VBScript %>
<!-- #include file="../subsub.asp" -->
<!-- #include virtual="/cgi-bin64/ampd/workflow/common/CommonFunc.asp" -->
<html><head><title>ワークフロー メイン</title>
<script src="common/SetMemberSubWin_Call.js"></script>
<script>
function goMenu() {
  location.href = "wf_menu.asp";
}
function goChumon(id) {
  document.f1.action = "chumonsho/chumonsho_top.asp?id=" + id;
  document.f1.submit();
}
</script>
</head>
<body>
<!-- <a href="old_main.asp">旧メイン</a> -->
<%
' Response.Redirect "old_main.asp"
%>
<a href="wf_inbox.asp">受信箱</a>
<input type="button" value="新規申請" onclick="goMenu()">
<input type="button" value="担当者を選ぶ" onclick="SetMemberSubWin_Call('f1','tanto')">
<a href="javascript:goChumon(1)">注文書を作る</a>
<form name="f1" method="post"></form>
</body></html>
