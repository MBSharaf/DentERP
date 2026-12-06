using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace DentERP.Integration.Tests;

/// <summary>Keys must survive container restarts, so they are written to the configured volume.</summary>
public sealed class DataProtectionKeysTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public void Keys_AreWrittenTo_TheConfiguredKeysPath()
    {
        var keysPath = Path.Combine(Path.GetTempPath(), $"denterp-dp-{Guid.NewGuid():N}");
        try
        {
            using var app = factory.WithWebHostBuilder(b => b.UseSetting("DataProtection:KeysPath", keysPath));
            var protector = app.Services.GetRequiredService<IDataProtectionProvider>().CreateProtector("test");

            var secret = protector.Protect("dent-erp");

            Assert.Equal("dent-erp", protector.Unprotect(secret));
            Assert.NotEmpty(Directory.GetFiles(keysPath, "key-*.xml"));
        }
        finally
        {
            if (Directory.Exists(keysPath))
                Directory.Delete(keysPath, recursive: true);
        }
    }
}
