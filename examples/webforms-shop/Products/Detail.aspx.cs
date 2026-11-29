using System;
using System.Web.UI;
namespace DemoShop {
  public partial class ProductDetail : Page {
    protected void AddCart_Click(object sender, EventArgs e) {
      Response.Redirect("~/Cart.aspx");
    }
  }
}
