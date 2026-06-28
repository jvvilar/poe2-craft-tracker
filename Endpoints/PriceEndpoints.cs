using PoeCraftTracker.Services;

namespace PoeCraftTracker.Endpoints;

public static class PriceEndpoints
{
    public static RouteGroupBuilder MapPriceEndpoints(this WebApplication app)
    {
        var group = app.MapGroup("/api");

        group.MapGet("/leagues", GetLeagues);
        group.MapGet("/prices", GetPrices);
        group.MapPost("/prices/refresh", RefreshPrices);

        return group;
    }

    private static async Task<IResult> GetLeagues(PriceService priceService, CancellationToken cancellationToken)
    {
        var leagues = await priceService.GetLeaguesAsync(cancellationToken);
        return Results.Ok(leagues);
    }

    private static async Task<IResult> GetPrices(
        string? league,
        bool? refresh,
        PriceService priceService,
        CancellationToken cancellationToken)
    {
        try
        {
            var prices = await priceService.GetPricesAsync(league, refresh ?? false, cancellationToken);
            return Results.Ok(prices);
        }
        catch (Exception)
        {
            return Results.Problem(
                title: "Unable to load prices",
                detail: "Could not fetch prices from poe.ninja and no cached data is available.",
                statusCode: StatusCodes.Status503ServiceUnavailable);
        }
    }

    private static async Task<IResult> RefreshPrices(
        string? league,
        PriceService priceService,
        CancellationToken cancellationToken)
    {
        try
        {
            var prices = await priceService.GetPricesAsync(league, forceRefresh: true, cancellationToken);
            return Results.Ok(prices);
        }
        catch (Exception)
        {
            return Results.Problem(
                title: "Unable to refresh prices",
                detail: "Could not fetch prices from poe.ninja and no cached data is available.",
                statusCode: StatusCodes.Status503ServiceUnavailable);
        }
    }
}
