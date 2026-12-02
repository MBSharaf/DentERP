using DentERP.Client;

namespace DentERP.Mobile;

public static class MauiProgram
{
    public static MauiApp CreateMauiApp()
    {
        var builder = MauiApp.CreateBuilder();
        builder.UseMauiApp<App>();

        builder.Services.AddSingleton(_ =>
        {
            var baseUrl = DeviceInfo.Platform == DevicePlatform.Android
                ? "http://10.0.2.2:5280"
                : "http://localhost:5280";
            return new DentErpApiClient(new HttpClient { BaseAddress = new Uri(baseUrl) });
        });

        builder.Services.AddSingleton<AppShell>();
        return builder.Build();
    }
}
