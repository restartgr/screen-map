using System;
using System.Web.UI;
namespace DemoShop {
  public partial class Dashboard : Page {
    protected void Page_Load(object sender, EventArgs e) {
      // only staff accounts see the order history link
      OrdersLink.Visible = User.IsInRole("Staff");
    }
  }
}
