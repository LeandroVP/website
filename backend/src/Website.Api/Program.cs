// The whole back end: one endpoint that answers "I'm alive".
// The front end calls it to find out whether the back end can be reached.

var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();

// GET /api/health  ->  {"status":"ok"}
app.MapGet("/api/health", () => new { status = "ok" });

app.Run();

// Lets the test project start this app in memory (see tests/Website.Api.Tests).
public partial class Program;
