<%
Response.ContentType = "text/csv"
Response.AddHeader "Content-Disposition", "attachment; filename=kosu.csv"
Response.Write "a,b,c"
%>
