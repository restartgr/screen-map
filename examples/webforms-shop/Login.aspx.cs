using System;
using System.Web.UI;
namespace DemoShop {
  public partial class Login : Page {
    protected void SignIn_Click(object sender, EventArgs e) {
      Response.Redirect("~/Dashboard.aspx");
    }
  }
}
