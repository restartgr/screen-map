using System;
using System.Web.UI;
namespace DemoShop {
  public partial class Checkout : Page {
    protected void PlaceOrder_Click(object sender, EventArgs e) {
      Response.Redirect("~/Orders/Detail.aspx?id=1001");
    }
  }
}
