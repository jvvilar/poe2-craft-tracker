namespace PoeCraftTracker.Data;

public class CraftExpense
{
    public int Id { get; set; }
    public int CraftAttemptId { get; set; }
    public CraftAttempt Attempt { get; set; } = null!;
    public string Currency { get; set; } = string.Empty;
    public string? CustomCurrency { get; set; }
    public decimal Quantity { get; set; }
    public decimal UnitPrice { get; set; }
    public PriceSource PriceSource { get; set; } = PriceSource.Manual;
    public int SortOrder { get; set; }
}
