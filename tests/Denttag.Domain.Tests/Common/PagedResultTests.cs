using Denttag.Application.Common;

namespace Denttag.Domain.Tests.Common;

public sealed class PagedResultTests
{
    [Fact]
    public void Create_ComputesTotalPagesAccurately()
    {
        var result = PagedResult<string>.Create(["a", "b"], page: 1, pageSize: 10, totalCount: 25);

        Assert.Equal(1, result.Page);
        Assert.Equal(10, result.PageSize);
        Assert.Equal(25, result.TotalCount);
        Assert.Equal(3, result.TotalPages);
        Assert.True(result.HasNextPage);
        Assert.False(result.HasPreviousPage);
    }

    [Fact]
    public void Create_WithZeroItems_ReturnsZeroPages()
    {
        var result = PagedResult<int>.Create([], page: 1, pageSize: 20, totalCount: 0);

        Assert.Equal(0, result.TotalPages);
        Assert.False(result.HasNextPage);
        Assert.False(result.HasPreviousPage);
    }

    [Fact]
    public void PagedQuery_ClampsOutOfBoundsPageAndPageSize()
    {
        var query = new PagedQuery { Page = -5, PageSize = 500 };

        Assert.Equal(1, query.NormalizedPage);
        Assert.Equal(100, query.NormalizedPageSize);
    }
}
