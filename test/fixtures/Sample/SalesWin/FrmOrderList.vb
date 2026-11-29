Public Class FrmOrderList
    Private Sub FrmOrderList_Load() Handles MyBase.Load
        lblTitle.Text = "受注一覧"
    End Sub
    Private Sub dgvOrders_CellDoubleClick() Handles dgvOrders.CellDoubleClick
        Using f As New FrmOrderDetail(123)
            f.ShowDialog()
        End Using
    End Sub
    Private Sub FrmOrderList_KeyDown(sender As Object, e As KeyEventArgs) Handles Me.KeyDown
        If e.KeyCode = Keys.F5 Then
            FrmCustomer.Show()
        End If
    End Sub
End Class
