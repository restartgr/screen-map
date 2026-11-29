<%@ Page Language="C#" Title="商品詳細" MasterPageFile="~/Site.master" CodeBehind="Detail.aspx.cs" Inherits="DemoShop.ProductDetail" %>
<asp:Content ContentPlaceHolderID="MainContent" runat="server">
  <h1>商品詳細</h1>
  <asp:Button ID="AddCart" runat="server" Text="カートに入れる" OnClick="AddCart_Click" />
</asp:Content>
