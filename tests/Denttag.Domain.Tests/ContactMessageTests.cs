using Denttag.Domain.Entities;
using Denttag.Domain.Exceptions;

namespace Denttag.Domain.Tests;

public sealed class ContactMessageTests
{
    private const string ValidMessage = "We want a demo of the system for our lab.";

    [Fact]
    public void Create_TrimsFields_AndStartsUnread()
    {
        var msg = ContactMessage.Create("  Ahmed Ali ", " ahmed@lab.eg ", null, " Nile Lab ", " Demo ", ValidMessage);

        Assert.Equal("Ahmed Ali", msg.FullName);
        Assert.Equal("ahmed@lab.eg", msg.Email);
        Assert.Null(msg.Phone);
        Assert.Equal("Nile Lab", msg.LabName);
        Assert.Equal("Demo", msg.Subject);
        Assert.False(msg.IsRead);
    }

    [Fact]
    public void Create_AcceptsPhoneOnly()
    {
        var msg = ContactMessage.Create("Ahmed", null, "01024549574", null, null, ValidMessage);

        Assert.Equal("01024549574", msg.Phone);
        Assert.Null(msg.Email);
    }

    [Fact]
    public void Create_RequiresName()
    {
        var ex = Assert.Throws<DomainRuleException>(() =>
            ContactMessage.Create("  ", "a@b.eg", null, null, null, ValidMessage));
        Assert.Equal("contact_name_required", ex.Code);
    }

    [Fact]
    public void Create_RequiresEmailOrPhone()
    {
        var ex = Assert.Throws<DomainRuleException>(() =>
            ContactMessage.Create("Ahmed", " ", null, null, null, ValidMessage));
        Assert.Equal("contact_channel_required", ex.Code);
    }

    [Theory]
    [InlineData("not-an-email")]
    [InlineData("a@b")]
    public void Create_RejectsInvalidEmail(string email)
    {
        var ex = Assert.Throws<DomainRuleException>(() =>
            ContactMessage.Create("Ahmed", email, null, null, null, ValidMessage));
        Assert.Equal("contact_email_invalid", ex.Code);
    }

    [Theory]
    [InlineData("12345")]
    [InlineData("phone-number")]
    public void Create_RejectsInvalidPhone(string phone)
    {
        var ex = Assert.Throws<DomainRuleException>(() =>
            ContactMessage.Create("Ahmed", null, phone, null, null, ValidMessage));
        Assert.Equal("contact_phone_invalid", ex.Code);
    }

    [Fact]
    public void Create_RejectsTooShortMessage()
    {
        var ex = Assert.Throws<DomainRuleException>(() =>
            ContactMessage.Create("Ahmed", "a@b.eg", null, null, null, "hi"));
        Assert.Equal("contact_message_length", ex.Code);
    }

    [Fact]
    public void Create_RejectsTooLongMessage()
    {
        var ex = Assert.Throws<DomainRuleException>(() =>
            ContactMessage.Create("Ahmed", "a@b.eg", null, null, null, new string('x', ContactMessage.MaxMessageLength + 1)));
        Assert.Equal("contact_message_length", ex.Code);
    }

    [Fact]
    public void MarkRead_SetsReadTimestamp()
    {
        var msg = ContactMessage.Create("Ahmed", "a@b.eg", null, null, null, ValidMessage);
        var at = new DateTimeOffset(2026, 12, 7, 10, 0, 0, TimeSpan.Zero);

        msg.MarkRead(at);

        Assert.True(msg.IsRead);
        Assert.Equal(at, msg.ReadAtUtc);
    }
}
