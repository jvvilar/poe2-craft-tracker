namespace PoeCraftTracker.Data;

public class CraftAttempt
{
    public int Id { get; set; }
    public int CraftId { get; set; }
    public Craft Craft { get; set; } = null!;
    public int AttemptNumber { get; set; }
    public CraftStatus Status { get; set; } = CraftStatus.InProgress;
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public List<CraftExpense> Expenses { get; set; } = [];
}
