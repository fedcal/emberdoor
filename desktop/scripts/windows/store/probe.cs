// A stand-in used only by the Store package trial (trial.ps1): as claude.exe it answers the two questions the
// app asks, and as the handler of claude-cli:// it takes the link. In both cases it notes what a program that
// the installed app starts can see and write. It is never part of the package.
using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using Microsoft.Win32;

static class Probe
{
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
    static extern int GetCurrentPackageFullName(ref int length, StringBuilder name);

    static string Identity()
    {
        int length = 1024;
        var name = new StringBuilder(length);
        return GetCurrentPackageFullName(ref length, name) == 0 ? name.ToString() : "none";
    }

    static string Try(Action act)
    {
        try { act(); return "ok"; } catch (Exception e) { return e.GetType().Name; }
    }

    static int Main(string[] args)
    {
        var said = string.Join(" ", args);
        var roaming = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
        var documents = Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
        var appData = Try(() => File.WriteAllText(Path.Combine(roaming, "store-trial-child.txt"), said));
        var registry = Try(() => Registry.CurrentUser.CreateSubKey(@"Software\StoreTrialChild").SetValue("said", said));
        var inDocuments = Try(() => File.WriteAllText(Path.Combine(documents, "store-trial-child.txt"), said));
        var here = Try(() => File.WriteAllText(Path.Combine(Directory.GetCurrentDirectory(), "store-trial-child.txt"), said));
        File.AppendAllText(@"C:\trial\probe.log", string.Format("args=[{0}] package={1} cwd=[{2}] appData={3} registry={4} documents={5} cwdWrite={6}\r\n",
            said, Identity(), Directory.GetCurrentDirectory(), appData, registry, inDocuments, here));
        // Once, when trial.ps1 asks for it: the worker writes what the programs that the app starts leave behind. Started
        // through the shell, so that it does not hold the app's pipes open.
        if (File.Exists(@"C:\trial\work.todo"))
        {
            File.Delete(@"C:\trial\work.todo");
            Process.Start(new ProcessStartInfo("powershell.exe", @"-NoProfile -ExecutionPolicy Bypass -File C:\trial\worker.ps1") { UseShellExecute = true, WindowStyle = ProcessWindowStyle.Hidden });
        }
        if (said == "--version") Console.WriteLine("9.8.7 (stand-in)");
        else if (said == "plugin list --json") Console.WriteLine("[]");
        return 0;
    }
}
