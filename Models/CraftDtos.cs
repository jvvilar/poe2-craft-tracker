using PoeCraftTracker.Data;

namespace PoeCraftTracker.Models;

public record CraftExpenseDto(
    string Currency,
    string? CustomCurrency,
    decimal Quantity,
    decimal UnitPrice,
    PriceSource PriceSource = PriceSource.Manual);

public record SaveAttemptRequest(
    string ItemName,
    string Notes,
    string DisplayCurrency,
    CraftStatus Status,
    IReadOnlyList<CraftExpenseDto> Expenses);

public record CraftSummaryDto(
    int Id,
    string ItemName,
    string DisplayCurrency,
    int AttemptCount,
    CraftStatus LatestStatus,
    decimal TotalSpentAllAttempts,
    DateTime UpdatedAt);

public record AttemptSummaryDto(
    int Id,
    int AttemptNumber,
    CraftStatus Status,
    decimal TotalSpent,
    DateTime UpdatedAt);

public record CraftProjectDto(
    int Id,
    string ItemName,
    string Notes,
    string DisplayCurrency,
    DateTime CreatedAt,
    DateTime UpdatedAt,
    IReadOnlyList<AttemptSummaryDto> Attempts);

public record AttemptDetailDto(
    int Id,
    int CraftId,
    int AttemptNumber,
    string ItemName,
    string Notes,
    string DisplayCurrency,
    CraftStatus Status,
    decimal TotalSpent,
    DateTime CreatedAt,
    DateTime UpdatedAt,
    IReadOnlyList<CraftExpenseDto> Expenses);
