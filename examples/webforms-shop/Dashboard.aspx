<%@ Page Language="C#" Title="ホーム" MasterPageFile="~/Site.master" CodeBehind="Dashboard.aspx.cs" Inherits="DemoShop.Dashboard" %>
<asp:Content ContentPlaceHolderID="MainContent" runat="server">
  <h1>ホーム</h1>
  <a href="~/Products/List.aspx">商品を見る</a>
  <asp:HyperLink ID="OrdersLink" runat="server" NavigateUrl="~/Orders/List.aspx" Text="注文履歴を見る" />
</asp:Content>
