Partial Class Order_Detail
    Inherits System.Web.UI.Page
    Protected Sub Page_Load(sender As Object, e As EventArgs) Handles Me.Load
        If Session("user") Is Nothing Then Response.Redirect("~/Login.aspx")
    End Sub
    Sub Back()
        Response.Redirect("/SalesWeb/Order/List.aspx")
    End Sub
End Class
