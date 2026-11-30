<%
' common header: session check
If Session("uid") = "" Then
  Response.Redirect "/cgi-bin64/ampd/workflow/amrd_logon.asp"
End If
%>
<!-- #include file="subsub_func.asp" -->
<div class="menu">
  <a href="/cgi-bin64/ampd/workflow/wf_main.asp">ワークフロー</a>
  <a href="/cgi-bin64/ampd/yoyaku/shin_yoyaku_all.asp">会議室予約</a>
</div>
