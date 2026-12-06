using Denttag.Application.Abstractions;
using Denttag.Domain.Entities;
using Denttag.Domain.Exceptions;
using Denttag.Domain.Rules;

namespace Denttag.Domain.Tests.Cases;

public sealed class FdiAndFileValidatorTests
{
    [Fact]
    public void FdiValidator_ParsesAndDeduplicatesValidTeeth()
    {
        var teeth = FdiToothValidator.ParseAndValidate("21, 11, 12, 11", ServiceUnitType.PerTooth);
        Assert.Equal([11, 12, 21], teeth);
        Assert.Equal("11, 12, 21", FdiToothValidator.FormatCsv(teeth));
    }

    [Theory]
    [InlineData("19")]
    [InlineData("00")]
    [InlineData("51")]
    [InlineData("abc")]
    public void FdiValidator_RejectsInvalidFdiNumbers(string badInput)
    {
        Assert.Throws<DomainRuleException>(() =>
            FdiToothValidator.ParseAndValidate(badInput, ServiceUnitType.PerTooth));
    }

    [Fact]
    public void CasePricingCalculator_ComputesTotalsAndClampsDiscount()
    {
        var (sub, disc, total) = CasePricingCalculator.ComputeTotals([4200m, 2200m], 500m);
        Assert.Equal(6400m, sub);
        Assert.Equal(500m, disc);
        Assert.Equal(5900m, total);
    }

    [Fact]
    public void FileSignatureValidator_AcceptsValidPngAndStl_AndBlocksRenamedExe()
    {
        byte[] pngHeader = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];
        var (ext, mime) = FileSignatureValidator.Validate("photo.png", pngHeader, 1024);
        Assert.Equal(".png", ext);
        Assert.Equal("image/png", mime);

        byte[] stlHeader = "solid dental_crown\n"u8.ToArray();
        var (stlExt, stlMime) = FileSignatureValidator.Validate("scan.stl", stlHeader, 50_000);
        Assert.Equal(".stl", stlExt);
        Assert.Equal("model/stl", stlMime);

        byte[] exeMasqueradingAsJpg = [0x4D, 0x5A, 0x90, 0x00];
        Assert.Throws<DomainRuleException>(() =>
            FileSignatureValidator.Validate("malware.jpg", exeMasqueradingAsJpg, 2048));
    }
}
