using System;
using System.Web.UI;
namespace DemoShop {
  public partial class Profile : Page {
    protected void SignOut_Click(object sender, EventArgs e) {
      Response.Redirect("~/Login.aspx");
    }
  }
}
