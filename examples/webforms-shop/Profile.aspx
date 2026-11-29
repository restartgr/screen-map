<%@ Page Language="C#" Title="マイページ" MasterPageFile="~/Site.master" CodeBehind="Profile.aspx.cs" Inherits="DemoShop.Profile" %>
<asp:Content ContentPlaceHolderID="MainContent" runat="server">
  <h1>マイページ</h1>
  <asp:Button ID="SignOut" runat="server" Text="ログアウト" OnClick="SignOut_Click" />
</asp:Content>
