<!-- #include file="../subsub.asp" -->
<html><head><title>—ˆ‹q—\–ñ ˆê——</title>
<script language="JavaScript">
<!--
// date picker opened in a small window; the URL is built in a variable
function openCal(field) {
  var url = "../workflow/common/SetDateSubWin.asp?field=" + field;
  var w = window.open(url, "cal", "width=300,height=280");
  w.focus();
}
$(function () {
  $('#btnNew').on('click', function () {
    location.href = 'raikyaku_sub.asp?mode=new';
  });
});
//-->
</script>
</head><body>
<input type="text" name="d1"><img src="../images/cal.gif" alt="ƒJƒŒƒ“ƒ_[" onclick="openCal('d1')">
<input type="button" id="btnNew" value="—ˆ‹q‚ð“o˜^">
</body></html>
