Public Class FrmMenu
    Private Sub btnOrder_Click() Handles btnOrder.Click
        FrmOrderList.Show() ' 受注一覧へ
    End Sub
    Private Sub mnuCustomer_Click(sender As Object, _
                                  e As EventArgs) _
            Handles mnuCustomer.Click
        ShowForm(Of FrmCustomer)()
        ' FrmSecret.Show()  ← コメントなので遷移ではない
        Dim msg As String = "It's FrmSecret.Show() in a string"
    End Sub
End Class
