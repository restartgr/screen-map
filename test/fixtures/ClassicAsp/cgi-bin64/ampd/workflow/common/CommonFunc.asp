<%
Function IsAdmin()
  IsAdmin = (Session("role") = "admin")
End Function
%>
