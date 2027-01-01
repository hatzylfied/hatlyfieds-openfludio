namespace Forma;

public partial class Studio
{
    readonly Dictionary<string,string> pluginFiles = new();
    readonly HashSet<Form> panels = new();
    string PluginRoots => Path.Combine(appData,"plugins.txt");
    string Personal => Path.Combine(appData,"Personal");
    string BankLocation(string file) {
        string outside=Path.Combine(Personal,"Library",file);
        return File.Exists(outside)?outside:Path.Combine(AppContext.BaseDirectory,"Library",file);
    }

    // Only read the PE header when indexing. A separate confirmation is required for every load.
    object Catalogue(string? add, string? remove) {
        var roots=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        if(File.Exists(PluginRoots))
            foreach(var dir in File.ReadAllLines(PluginRoots))
                if(Path.IsPathFullyQualified(dir)&&!dir.StartsWith(@"\\"))roots.Add(dir);
        if(remove!=null)roots.Remove(remove);
        if(add!=null) {
            if(add.StartsWith(@"\\")||Path.GetPathRoot(add)==add)throw new Exception("Choose a local plugin folder.");
            roots.Add(add);
        }
        if(add!=null||remove!=null)File.WriteAllLines(PluginRoots,roots);
        var all=roots.Concat(new[]{Path.Combine(Personal,"Plugins"),Path.Combine(Personal,"MeowSynth"),
            Path.Combine(AppContext.BaseDirectory,"Plugins"),Path.Combine(AppContext.BaseDirectory,"MeowSynth"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonProgramFiles),"VST2"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonProgramFiles),"VST3"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","Common","VST3"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),"VstPlugins"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),"VstPlugins")});
        var seen=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var found=new List<object>();
        var paths=new Dictionary<string,string>();
        var options=new EnumerationOptions{RecurseSubdirectories=true,MaxRecursionDepth=5,IgnoreInaccessible=true,AttributesToSkip=FileAttributes.ReparsePoint|FileAttributes.System};
        foreach(var dir in all.Distinct(StringComparer.OrdinalIgnoreCase).Where(Directory.Exists)){
            try{
                foreach(var path in Directory.EnumerateFiles(dir,"*",options).Where(p=>p.EndsWith(".dll",StringComparison.OrdinalIgnoreCase)||p.EndsWith(".vst3",StringComparison.OrdinalIgnoreCase))){
                    if(seen.Count>=2500)break;
                    if(path.Contains(@".vst3\",StringComparison.OrdinalIgnoreCase)&&!path.EndsWith(".vst3",StringComparison.OrdinalIgnoreCase))continue;
                    if(!seen.Add(path))continue;
                    try{
                        int bits=Instrument.NeedsBridge(path)?32:64;
                        string id=Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(path)));
                        paths[id]=path;
                        found.Add(new{id,bits,format=path.EndsWith(".vst3",StringComparison.OrdinalIgnoreCase)?"VST3":"VST2",name=Path.GetFileNameWithoutExtension(path),folder=Path.GetDirectoryName(path)});
                    }catch(Exception){}
                }
            }catch(IOException){}catch(UnauthorizedAccessException){}
        }
        lock(pluginFiles){
            pluginFiles.Clear();
            foreach(var entry in paths)pluginFiles.Add(entry.Key,entry.Value);
        }
        return new{items=found,folders=roots.ToArray(),limited=seen.Count>=2500};
    }
    void TileWindows(){
        var area=Screen.FromControl(this).WorkingArea;
        var windows=panels.Prepend((Form)this).ToArray();
        int columns=(int)Math.Ceiling(Math.Sqrt(windows.Length));
        int rows=(int)Math.Ceiling((double)windows.Length/columns);
        int width=area.Width/columns,height=area.Height/rows;
        for(int i=0;i<windows.Length;i++){
            var p=windows[i];p.WindowState=FormWindowState.Normal;
            int w=Math.Max(width,p.MinimumSize.Width),h=Math.Max(height,p.MinimumSize.Height);
            p.Bounds=new Rectangle(area.Left+Math.Min(i%columns*width,Math.Max(0,area.Width-w)),
                area.Top+Math.Min(i/columns*height,Math.Max(0,area.Height-h)),w,h);
        }
    }
}
