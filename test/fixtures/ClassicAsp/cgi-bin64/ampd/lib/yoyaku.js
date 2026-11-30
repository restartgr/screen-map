// script of the meeting-room list only
$(document).on('click', '.cal', function () { openYoyakuCal(this); });
function openYoyakuCal(el) {
  var page = "/cgi-bin64/ampd/workflow/common/SetDateSubWin.asp";
  window.open(page + "?t=" + el.id, "cal", "width=300");
}
