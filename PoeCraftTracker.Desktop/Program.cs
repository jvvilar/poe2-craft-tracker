namespace PoeCraftTracker.Desktop;

internal static class Program
{
    [STAThread]
    private static void Main()
    {
        ApplicationConfiguration.Initialize();

        MainForm? mainForm = null;
        using var singleInstance = new SingleInstanceManager(() => mainForm?.BringToForeground());

        if (!singleInstance.IsFirstInstance)
        {
            if (!singleInstance.SignaledExistingInstance)
            {
                MessageBox.Show(
                    "PoE Craft Tracker is already running.",
                    "PoE Craft Tracker",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Information);
            }

            return;
        }

        mainForm = new MainForm();
        Application.Run(mainForm);
    }
}
