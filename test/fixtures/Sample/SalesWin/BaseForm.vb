Public Class BaseForm
    Protected Sub ShowForm(Of T As {Form, New})()
        Dim f As New T
        f.Show()
    End Sub
End Class
