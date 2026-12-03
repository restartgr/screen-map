// opens the order-recipient picker
function setChumonsaki(form) {
  var wkURL = "";
  var wkIchi = "width=600,height=400";
  wkURL = "/ampd/workflow/chumonsho/SetChumonSubWinEBS.asp";
  wkURL += "?form=" + form;
  var newWin = window.open(wkURL, 'SetGyoushaSubWin', wkIchi + ',resizable=yes,scrollbars=yes');
  newWin.focus();
}
