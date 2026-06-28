using Microsoft.EntityFrameworkCore;

using PoeCraftTracker.Data;

using PoeCraftTracker.Models;



namespace PoeCraftTracker.Endpoints;



public static class CraftEndpoints

{

    public static RouteGroupBuilder MapCraftEndpoints(this WebApplication app)

    {

        var group = app.MapGroup("/api/crafts");



        group.MapGet("/", ListCrafts);

        group.MapGet("/{id:int}", GetCraft);

        group.MapGet("/{id:int}/attempts/{attemptId:int}", GetAttempt);

        group.MapPost("/", CreateCraft);

        group.MapPost("/{id:int}/attempts", CreateAttempt);

        group.MapPut("/{id:int}/attempts/{attemptId:int}", UpdateAttempt);

        group.MapPost("/{id:int}/duplicate", DuplicateCraft);

        group.MapDelete("/{id:int}", DeleteCraft);



        return group;

    }



    private static async Task<IResult> ListCrafts(AppDbContext db)

    {

        var crafts = await db.Crafts

            .AsNoTracking()

            .Include(c => c.Attempts)

                .ThenInclude(a => a.Expenses)

            .OrderByDescending(c => c.UpdatedAt)

            .ToListAsync();



        return Results.Ok(crafts.Select(ToSummary));

    }



    private static async Task<IResult> GetCraft(int id, AppDbContext db)

    {

        var craft = await db.Crafts

            .AsNoTracking()

            .Include(c => c.Attempts)

                .ThenInclude(a => a.Expenses)

            .FirstOrDefaultAsync(c => c.Id == id);



        return craft is null ? Results.NotFound() : Results.Ok(ToProject(craft));

    }



    private static async Task<IResult> GetAttempt(int id, int attemptId, AppDbContext db)

    {

        var attempt = await db.CraftAttempts

            .AsNoTracking()

            .Include(a => a.Expenses.OrderBy(e => e.SortOrder))

            .Include(a => a.Craft)

            .FirstOrDefaultAsync(a => a.Id == attemptId && a.CraftId == id);



        return attempt is null ? Results.NotFound() : Results.Ok(ToAttemptDetail(attempt));

    }



    private static async Task<IResult> CreateCraft(SaveAttemptRequest request, AppDbContext db)

    {

        var now = DateTime.UtcNow;

        var craft = new Craft

        {

            ItemName = request.ItemName.Trim(),

            Notes = request.Notes.Trim(),

            DisplayCurrency = request.DisplayCurrency,

            CreatedAt = now,

            UpdatedAt = now,

            Attempts =

            [

                new CraftAttempt

                {

                    AttemptNumber = 1,

                    Status = request.Status,

                    CreatedAt = now,

                    UpdatedAt = now,

                    Expenses = MapExpenses(request.Expenses)

                }

            ]

        };



        db.Crafts.Add(craft);

        await db.SaveChangesAsync();



        var attempt = craft.Attempts[0];

        attempt.Craft = craft;

        return Results.Created($"/api/crafts/{craft.Id}/attempts/{attempt.Id}", ToAttemptDetail(attempt));

    }



    private static async Task<IResult> CreateAttempt(int id, AppDbContext db)

    {

        var craft = await db.Crafts

            .Include(c => c.Attempts)

            .FirstOrDefaultAsync(c => c.Id == id);



        if (craft is null)

            return Results.NotFound();



        var now = DateTime.UtcNow;

        var nextNumber = craft.Attempts.Count > 0

            ? craft.Attempts.Max(a => a.AttemptNumber) + 1

            : 1;



        var attempt = new CraftAttempt

        {

            CraftId = craft.Id,

            AttemptNumber = nextNumber,

            Status = CraftStatus.InProgress,

            CreatedAt = now,

            UpdatedAt = now,

            Expenses = []

        };



        craft.Attempts.Add(attempt);

        craft.UpdatedAt = now;

        await db.SaveChangesAsync();



        attempt.Craft = craft;

        return Results.Created($"/api/crafts/{craft.Id}/attempts/{attempt.Id}", ToAttemptDetail(attempt));

    }



    private static async Task<IResult> UpdateAttempt(int id, int attemptId, SaveAttemptRequest request, AppDbContext db)

    {

        var craft = await db.Crafts

            .Include(c => c.Attempts)

                .ThenInclude(a => a.Expenses)

            .FirstOrDefaultAsync(c => c.Id == id);



        if (craft is null)

            return Results.NotFound();



        var attempt = craft.Attempts.FirstOrDefault(a => a.Id == attemptId);

        if (attempt is null)

            return Results.NotFound();



        craft.ItemName = request.ItemName.Trim();

        craft.Notes = request.Notes.Trim();

        craft.DisplayCurrency = request.DisplayCurrency;

        craft.UpdatedAt = DateTime.UtcNow;



        attempt.Status = request.Status;

        attempt.UpdatedAt = DateTime.UtcNow;



        db.CraftExpenses.RemoveRange(attempt.Expenses);

        attempt.Expenses = MapExpenses(request.Expenses);



        await db.SaveChangesAsync();



        attempt.Craft = craft;

        return Results.Ok(ToAttemptDetail(attempt));

    }



    private static async Task<IResult> DuplicateCraft(int id, AppDbContext db)

    {

        var source = await db.Crafts

            .AsNoTracking()

            .Include(c => c.Attempts)

                .ThenInclude(a => a.Expenses)

            .FirstOrDefaultAsync(c => c.Id == id);



        if (source is null)

            return Results.NotFound();



        var now = DateTime.UtcNow;

        var baseName = source.ItemName.TrimEnd();

        var copyName = baseName.Length + 7 <= 256 ? $"{baseName} (copy)" : baseName;



        var craft = new Craft

        {

            ItemName = copyName,

            Notes = source.Notes,

            DisplayCurrency = source.DisplayCurrency,

            CreatedAt = now,

            UpdatedAt = now,

            Attempts = source.Attempts

                .OrderBy(a => a.AttemptNumber)

                .Select(a => new CraftAttempt

                {

                    AttemptNumber = a.AttemptNumber,

                    Status = a.Status,

                    CreatedAt = now,

                    UpdatedAt = now,

                    Expenses = a.Expenses

                        .OrderBy(e => e.SortOrder)

                        .Select(e => new CraftExpense

                        {

                            Currency = e.Currency,

                            CustomCurrency = e.CustomCurrency,

                            Quantity = e.Quantity,

                            UnitPrice = e.UnitPrice,

                            PriceSource = e.PriceSource,

                            SortOrder = e.SortOrder

                        })

                        .ToList()

                })

                .ToList()

        };



        db.Crafts.Add(craft);

        await db.SaveChangesAsync();



        return Results.Created($"/api/crafts/{craft.Id}", ToProject(craft));

    }



    private static async Task<IResult> DeleteCraft(int id, AppDbContext db)

    {

        var craft = await db.Crafts.FindAsync(id);

        if (craft is null)

            return Results.NotFound();



        db.Crafts.Remove(craft);

        await db.SaveChangesAsync();



        return Results.NoContent();

    }



    private static List<CraftExpense> MapExpenses(IReadOnlyList<CraftExpenseDto> expenses) =>

        expenses.Select((e, index) => new CraftExpense

        {

            Currency = e.Currency,

            CustomCurrency = string.IsNullOrWhiteSpace(e.CustomCurrency) ? null : e.CustomCurrency.Trim(),

            Quantity = e.Quantity,

            UnitPrice = e.UnitPrice,

            PriceSource = e.PriceSource,

            SortOrder = index

        }).ToList();



    private static decimal CalculateTotal(IEnumerable<CraftExpense> expenses) =>

        expenses.Sum(e => e.Quantity * e.UnitPrice);



    private static CraftStatus GetLatestStatus(Craft craft)

    {

        var latest = craft.Attempts

            .OrderByDescending(a => a.AttemptNumber)

            .FirstOrDefault();

        return latest?.Status ?? CraftStatus.InProgress;

    }



    private static decimal CalculateTotalAllAttempts(Craft craft) =>

        craft.Attempts.Sum(a => CalculateTotal(a.Expenses));



    private static CraftSummaryDto ToSummary(Craft craft) =>

        new(

            craft.Id,

            craft.ItemName,

            craft.DisplayCurrency,

            craft.Attempts.Count,

            GetLatestStatus(craft),

            CalculateTotalAllAttempts(craft),

            craft.UpdatedAt);



    private static CraftProjectDto ToProject(Craft craft) =>

        new(

            craft.Id,

            craft.ItemName,

            craft.Notes,

            craft.DisplayCurrency,

            craft.CreatedAt,

            craft.UpdatedAt,

            craft.Attempts

                .OrderBy(a => a.AttemptNumber)

                .Select(a => new AttemptSummaryDto(

                    a.Id,

                    a.AttemptNumber,

                    a.Status,

                    CalculateTotal(a.Expenses),

                    a.UpdatedAt))

                .ToList());



    private static AttemptDetailDto ToAttemptDetail(CraftAttempt attempt) =>

        new(

            attempt.Id,

            attempt.CraftId,

            attempt.AttemptNumber,

            attempt.Craft.ItemName,

            attempt.Craft.Notes,

            attempt.Craft.DisplayCurrency,

            attempt.Status,

            CalculateTotal(attempt.Expenses),

            attempt.CreatedAt,

            attempt.UpdatedAt,

            attempt.Expenses

                .OrderBy(e => e.SortOrder)

                .Select(e => new CraftExpenseDto(

                    e.Currency,

                    e.CustomCurrency,

                    e.Quantity,

                    e.UnitPrice,

                    e.PriceSource))

                .ToList());

}

