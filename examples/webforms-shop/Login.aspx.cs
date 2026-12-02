using System;
using System.Web.UI;
namespace DemoShop {
  public partial class Login : Page {
    protected void SignIn_Click(object sender, EventArgs e) {
      if ((string)Session["Role"] == "admin") {
        Response.Redirect("~/Dashboard.aspx");
      } else {
        Response.Redirect("~/Profile.aspx");
      }
    }
  }
}
