using System.Net;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Website.Api.Tests;

// WebApplicationFactory<Program> starts the real app in memory, so no port or server is needed.
public sealed class HealthTests(WebApplicationFactory<Program> factory) : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task HealthRespondsWithStatusOk()
    {
        var client = factory.CreateClient();

        var response = await client.GetAsync("/api/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("""{"status":"ok"}""", await response.Content.ReadAsStringAsync());
    }
}
