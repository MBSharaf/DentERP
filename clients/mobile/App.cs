namespace DentERP.Mobile;

public sealed class App : Microsoft.Maui.Controls.Application
{
    public App(AppShell shell)
    {
        MainPage = shell;
    }
}

public sealed class AppShell : Shell
{
    public AppShell(DentERP.Client.DentErpApiClient api)
    {
        FlowDirection = FlowDirection.RightToLeft;
        Title = "Dent ERP";

        Items.Add(new TabBar
        {
            Items =
            {
                new ShellContent { Title = "لوحة المالك", Content = new OwnerDashboardPage(api) },
                new ShellContent { Title = "فني / QR", Content = new TechnicianScanPage(api) },
                new ShellContent { Title = "المندوب", Content = new CourierRoutePage(api) },
            },
        });
    }
}

public sealed class OwnerDashboardPage : ContentPage
{
    public OwnerDashboardPage(DentERP.Client.DentErpApiClient api)
    {
        Title = "Dent ERP — متابعة المعمل";
        var summary = new Label { Text = "سجّل الدخول لعرض إيرادات المعمل والحالات النشطة.", FontSize = 15 };
        var loginBtn = new Button { Text = "دخول تجريبي (معمل النيل)", BackgroundColor = Color.FromArgb("#FF5722"), TextColor = Colors.White };
        loginBtn.Clicked += async (_, _) =>
        {
            await api.LoginAsync("owner@nilelab.eg", "DentErp@123", "DentERP MAUI Mobile");
            var dash = await api.GetExecutiveDashboardAsync();
            summary.Text = $"إيراد الشهر: {dash.MonthlyRevenue:N0} ج.م\nالحالات النشطة: {dash.ActiveCasesCount}\nالمستحقات: {dash.TotalReceivables:N0} ج.م";
        };
        Content = new VerticalStackLayout { Padding = 20, Spacing = 14, Children = { summary, loginBtn } };
    }
}

public sealed class TechnicianScanPage : ContentPage
{
    public TechnicianScanPage(DentERP.Client.DentErpApiClient api)
    {
        Title = "مسح تذكرة الحالة (QR)";
        var codeEntry = new Entry { Placeholder = "أدخل أو امسح رقم الحالة (مثال: NL-2026-00001)" };
        var resultLabel = new Label { FontSize = 14 };
        var lookupBtn = new Button { Text = "بحث عن الحالة", BackgroundColor = Color.FromArgb("#76ABAE"), TextColor = Colors.White };
        lookupBtn.Clicked += async (_, _) =>
        {
            var res = await api.ListCasesAsync(codeEntry.Text, pageSize: 5);
            var first = res.Items.FirstOrDefault();
            resultLabel.Text = first is null
                ? "لم يتم العثور على الحالة."
                : $"{first.CaseNumber} — {first.PatientName} ({first.PrimaryServiceAr}) · التقدم {first.ProgressPercent}%";
        };
        Content = new VerticalStackLayout { Padding = 20, Spacing = 12, Children = { codeEntry, lookupBtn, resultLabel } };
    }
}

public sealed class CourierRoutePage : ContentPage
{
    public CourierRoutePage(DentERP.Client.DentErpApiClient api)
    {
        Title = "مسار المندوب اليومي";
        var list = new Label { Text = "اضغط تحديث لتحميل الحالات الجاهزة للتسليم.", FontSize = 14 };
        var refreshBtn = new Button { Text = "تحديث خط السير", BackgroundColor = Color.FromArgb("#303841"), TextColor = Colors.White };
        refreshBtn.Clicked += async (_, _) =>
        {
            var res = await api.ListCasesAsync(pageSize: 20);
            list.Text = string.Join("\n", res.Items.Select(c => $"• {c.CaseNumber} — {c.PatientName} ({c.DoctorNameAr})"));
        };
        Content = new VerticalStackLayout { Padding = 20, Spacing = 12, Children = { refreshBtn, list } };
    }
}
