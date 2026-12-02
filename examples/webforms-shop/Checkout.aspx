<%@ Page Language="C#" Title="注文確認" MasterPageFile="~/Site.master" CodeBehind="Checkout.aspx.cs" Inherits="DemoShop.Checkout" %>
<asp:Content ContentPlaceHolderID="MainContent" runat="server">
  <h1>注文確認</h1>
  <asp:Button ID="PlaceOrder" runat="server" Text="注文を確定" OnClick="PlaceOrder_Click" />
  <asp:Button ID="PayByCard" runat="server" Text="カードで支払う" OnClick="PayByCard_Click" />
</asp:Content>
