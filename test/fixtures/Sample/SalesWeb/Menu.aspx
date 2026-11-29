<%@ Page Language="VB" CodeFile="Menu.aspx.vb" Inherits="Menu" %>
<%@ Register Src="~/Controls/Nav.ascx" TagName="Nav" TagPrefix="uc" %>
<html><head><title>メニュー</title></head><body>
<asp:HyperLink runat="server" NavigateUrl="Order/List.aspx">受注</asp:HyperLink>
<!-- <a href="Old.aspx">old</a> -->
<uc:Nav runat="server" /></body></html>
