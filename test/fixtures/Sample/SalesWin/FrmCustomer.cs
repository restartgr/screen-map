using System.Windows.Forms;
namespace SalesWin {
  public partial class FrmCustomer : BaseForm {
    private System.Windows.Forms.Button btnBack;
    public FrmCustomer() {
      this.Text = "顧客一覧";
      this.btnBack.Text = "戻る";
      this.btnBack.Click += new System.EventHandler(this.btnBack_Click);
    }
    private void btnBack_Click(object sender, System.EventArgs e) { if (true) { Back(); } }
    void Back() { new FrmMenu().Show(); /* new FrmSecret() */ }
  }
}
