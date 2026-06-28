namespace PoeCraftTracker.Data;

public class Craft
{
    public int Id { get; set; }
    public string ItemName { get; set; } = string.Empty;
    public string Notes { get; set; } = string.Empty;
    public string DisplayCurrency { get; set; } = "chaos";
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public List<CraftAttempt> Attempts { get; set; } = [];
}
