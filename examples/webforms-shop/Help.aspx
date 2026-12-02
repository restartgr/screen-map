<%@ Page Language="C#" Title="ヘルプ" MasterPageFile="~/Site.master" %>
<asp:Content ContentPlaceHolderID="MainContent" runat="server">
  <h1>ヘルプ</h1>
  <a href="~/Dashboard.aspx">ホームへ戻る</a>
  <asp:HyperLink runat="server" NavigateUrl="https://support.example.com/manual" Text="オンラインマニュアル" />
</asp:Content>
