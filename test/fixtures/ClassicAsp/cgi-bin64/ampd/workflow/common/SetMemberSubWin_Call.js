// opens the member picker
function SetMemberSubWin_Call(form, field) {
  var w = window.open("/cgi-bin64/ampd/workflow/common/SetMemberSubWin.asp?f=" + form + "&e=" + field, "sub", "width=400");
  w.focus();
}
