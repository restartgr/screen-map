// opens the order-recipient picker
function setChumonsaki(form) {
  var wkURL = "";
  var wkIchi = "width=600,height=400";
  wkURL = "/ampd/workflow/chumonsho/SetChumonSubWinEBS.asp";
  wkURL += "?form=" + form;
  var newWin = window.open(wkURL, 'SetGyoushaSubWin', wkIchi + ',resizable=yes,scrollbars=yes');
  newWin.focus();
}
function setChumonsaki2(formName, title, secCode) {
// SetRingiSubWin 呼び出し用スクリプト
  var wkIchi = "width=600,height=400";
  var wkURL = '';
    wkURL += '/workflow/chumonsho/SetChumonSubWinEBS.asp';
    wkURL += '?ownerFormName=' + formName;
    wkURL += '&title=' + title;
  var newWin = window.open(wkURL, 'SetRingiSubWin', wkIchi + ',resizable=yes,scrollbars=yes');
    newWin.focus();
}
// opens the ringi search
function setRingi(form) {
  var wkURL = "/ampd/workflow/common/SetRingiSubWin.asp?form=" + form;
  var newWin = window.open(wkURL, 'SetRingiSubWin', 'width=600');
}
