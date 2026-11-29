VERSION 5.00
Begin VB.Form frmLogin
   Caption         =   "ログイン（旧）"
   ClientHeight    =   3000
   Begin VB.CommandButton cmdOK
      Caption         =   "OK"
   End
End
Attribute VB_Name = "frmLogin"
Private Sub cmdOK_Click()
    frmMain.Show
    Unload Me
End Sub
