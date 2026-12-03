// opens the order-recipient picker
function setChumonsaki(form) {
  var wkURL = "";
  var wkIchi = "width=600,height=400";
  wkURL = "/ampd/workflow/chumonsho/SetChumonSubWinEBS.asp";
  wkURL += "?form=" + form;
  var newWin = window.open(wkURL, 'SetGyoushaSubWin', wkIchi + ',resizable=yes,scrollbars=yes');
  newWin.focus();
}
// opens the ringi search
function setRingi(form) {
  var wkURL = "/ampd/workflow/common/SetRingiSubWin.asp?form=" + form;
  var newWin = window.open(wkURL, 'SetRingiSubWin', 'width=600');
}
