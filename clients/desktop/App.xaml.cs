using System.Windows;
using Wpf.Ui.Appearance;

namespace Denttag.Desktop;

public partial class App : System.Windows.Application
{
    public static void ApplyDenttagTheme(bool dark)
    {
        ApplicationThemeManager.Apply(dark ? ApplicationTheme.Dark : ApplicationTheme.Light);
        var dicts = Current.Resources.MergedDictionaries;
        if (dicts.Count >= 3)
        {
            dicts[2] = new ResourceDictionary
            {
                Source = new Uri(dark ? "Themes/DenttagDark.xaml" : "Themes/DenttagLight.xaml", UriKind.Relative),
            };
        }
    }
}
