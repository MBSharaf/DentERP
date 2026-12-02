using System.Windows;
using Wpf.Ui.Appearance;

namespace DentERP.Desktop;

public partial class App : System.Windows.Application
{
    public static void ApplyDentErpTheme(bool dark)
    {
        ApplicationThemeManager.Apply(dark ? ApplicationTheme.Dark : ApplicationTheme.Light);
        var dicts = Current.Resources.MergedDictionaries;
        if (dicts.Count >= 3)
        {
            dicts[2] = new ResourceDictionary
            {
                Source = new Uri(dark ? "Themes/DentErpDark.xaml" : "Themes/DentErpLight.xaml", UriKind.Relative),
            };
        }
    }
}
