using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System.Text;
using System.Text.Json;
using System.IO.Compression;
using System.Reflection;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Drawing;
using System.Windows.Forms;
using System.Text.RegularExpressions;

namespace Forma;

internal static class Program
{
    [STAThread]
    static void Main(string[] args)
    {
        ApplicationConfiguration.Initialize();
        if(args.Length==1 && args[0]=="--instrument"){ VstWorker.Run(); return; }
        Application.Run(new Studio(args));
    }
}

public partial class Studio : Form
{
    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h,int attr,ref int value,int sz);
    readonly WebView2 web=new(){Dock=DockStyle.Fill,DefaultBackgroundColor=Color.FromArgb(17,19,23)};
    readonly string[] args;
    readonly string appData=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"OpenFludio");
    readonly Dictionary<string,string> samples=new();
    readonly Dictionary<string,Instrument> plugins=new();
    readonly KeyboardIn keys=new();
    static readonly Dictionary<string,string> banks=new(){
        ["undertale.sf2"]="UNDERTALE Soundfont 2.sf2",["sgm.sf2"]="SGM_V2_01_part2.sf2",["grand.sf2"]="YDP Grand.sf2",["bright.sf2"]="Bright Upright.sf2"
    };
    readonly HashSet<string> roots=new(StringComparer.OrdinalIgnoreCase);
    readonly Dictionary<string,MemoryStream> transfers=new();
    readonly Dictionary<string,(MemoryStream bytes,ZipArchive zip)> stemFiles=new();
    bool changed,testing=false;
    static readonly HashSet<string> audioExt=new(StringComparer.OrdinalIgnoreCase){".wav",".mp3",".ogg",".flac",".m4a",".aac",".oga"};
    public Studio(string[] args) {
        this.args=args;
#if FORMA_VERIFY
        testing=args.Contains("--verify");
#endif
        #if LITE_EDITION
        appData=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"OpenFludioLite");
#endif
        if(testing)appData=Path.Combine(Environment.CurrentDirectory,"verify-profile");
        Text="OpenFludio 5";BackColor=web.DefaultBackgroundColor;
        Icon=Icon.ExtractAssociatedIcon(Environment.ProcessPath!);
        StartPosition=FormStartPosition.CenterScreen;
        MinimumSize=new Size(880,620);ClientSize=new Size(1440,880);
        if(!testing)WindowState=FormWindowState.Maximized;
        Controls.Add(web);
        Shown+=async (_,_)=>{try{await Init();}catch(Exception e){if(testing)File.WriteAllText("failure.log",e.ToString());else MessageBox.Show(e.Message,"OpenFludio");Close();}};
        FormClosing+=(_,e)=>{if(changed&&!testing && e.CloseReason==CloseReason.UserClosing)
            e.Cancel=MessageBox.Show("Close without saving your changes?","OpenFludio",MessageBoxButtons.YesNo,MessageBoxIcon.Warning,MessageBoxDefaultButton.Button2)!=DialogResult.Yes;};
        FormClosed+=(_,_)=>{keys.Dispose();foreach(var p in plugins.Values)p.Dispose();web.Dispose();};
    }
    async Task Init(){
        int dark=1;DwmSetWindowAttribute(Handle,20,ref dark,4);
        Directory.CreateDirectory(appData);
        var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(appData,"WebView"),new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required --disable-background-timer-throttling"));
        await web.EnsureCoreWebView2Async(env);
        var w=web.CoreWebView2;
        w.Settings.AreDefaultContextMenusEnabled=false; w.Settings.AreDevToolsEnabled=testing;w.Settings.AreBrowserAcceleratorKeysEnabled=false;w.Settings.IsStatusBarEnabled=false;
        w.Settings.IsZoomControlEnabled=false;
        w.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All);
        w.WebResourceRequested+=(_,e)=>{
            var uri=new Uri(e.Request.Uri);string file=uri.AbsolutePath.Trim('/');
            if (file=="") file="index.html";
            var stream=uri.Host=="forma.local"&&!file.Contains('/')?Assembly.GetExecutingAssembly().GetManifestResourceStream("Forma.web."+file):null;
            if(uri.Host=="forma.local"&&banks.TryGetValue(file,out var filename)){
                var location=BankLocation(filename);

                try{if(File.Exists(location)){
                    if(file=="undertale.sf2" && int.TryParse(uri.Query.TrimStart('?'),out int block) && block>=0 && block<512){
                        using var bank=File.OpenRead(location);
                        bank.Position=block*1048576L;
                        var buf=new byte[Math.Min(1048576L,Math.Max(0,bank.Length-bank.Position))];
                        bank.ReadExactly(buf);stream=new MemoryStream(buf);
                    }else stream=File.OpenRead(location);
                }}catch(IOException){}
            }
            if(uri.Host=="forma.local" && Regex.IsMatch(file,@"^drums/[a-z0-9-]+\.(wav|flac)$")){
                string samplePath=Path.Combine(AppContext.BaseDirectory,"Library","Drums",file.Substring(6));
                try{if(File.Exists(samplePath))stream=File.OpenRead(samplePath);}catch(IOException){}
            }
            string mime=Path.GetExtension(file) switch{".wav"=>"audio/wav",".flac"=>"audio/flac",".css"=>"text/css",".js"=>"text/javascript",".png"=>"image/png",".sf2"=>"application/octet-stream",_=>"text/html"};
            e.Response=env.CreateWebResourceResponse(stream??new MemoryStream(),stream!=null?200:404,stream!=null?"OK":"Not found","Content-Type: "+mime+"; charset=utf-8\r\nCache-Control: no-store");
        };
        w.NavigationStarting+=(_,e)=>{if(!e.Uri.StartsWith("https://forma.local/"))e.Cancel=true;};
        // Track independent editors so they can be tiled or docked together.
        FormClosed+=(_,_)=>{foreach(var p in panels.ToArray())p.Close();};
        w.NewWindowRequested+=async (_,e)=>{
            e.Handled=true;
            if(e.Uri!="about:blank" && e.Uri!="")return;
            var def=e.GetDeferral();
            var pos=System.Windows.Forms.Cursor.Position;
            var area=Screen.FromPoint(pos).WorkingArea;
            var panel=new Form{Text="OpenFludio • Piano roll",Icon=this.Icon,StartPosition=FormStartPosition.Manual,MinimumSize=new Size(540,360),Size=new Size(Math.Min(890,area.Width),Math.Min(580,area.Height))};
            panel.Location=new Point(Math.Clamp(pos.X-160,area.Left,Math.Max(area.Left,area.Right-panel.Width)),Math.Clamp(pos.Y-30,area.Top,Math.Max(area.Top,area.Bottom-panel.Height)));
            var child=new WebView2{Dock=DockStyle.Fill,DefaultBackgroundColor=web.DefaultBackgroundColor};
            panels.Add(panel);panel.FormClosed+=(_,_)=>panels.Remove(panel);
            try{
                panel.Controls.Add(child);panel.Show();int mode=1;DwmSetWindowAttribute(panel.Handle,20,ref mode,4);
                await child.EnsureCoreWebView2Async(env);
                var c=child.CoreWebView2;
                c.Settings.AreDefaultContextMenusEnabled=false;c.Settings.AreBrowserAcceleratorKeysEnabled=false;c.Settings.IsZoomControlEnabled=false;
                c.NavigationStarting+=(_,a)=>a.Cancel=a.Uri!="about:blank";
                c.NewWindowRequested+=(_,a)=>a.Handled=true;
                c.WebMessageReceived+=(_,a)=>{
                    if(a.TryGetWebMessageAsString()=="pin") {
                        panel.TopMost=!panel.TopMost;
                        panel.Text=c.DocumentTitle+(panel.TopMost?"  •  Pinned":"");
                    }
                };
                c.DocumentTitleChanged+=(_,_)=>panel.Text=c.DocumentTitle;
                c.WindowCloseRequested+=(_,_)=>panel.BeginInvoke((Action)panel.Close);
                e.NewWindow=c;
            }catch(Exception){panel.Close();}
            finally{def.Complete();}
        };
        w.PermissionRequested+=(_,e)=>e.State=CoreWebView2PermissionState.Deny;
        w.DocumentTitleChanged+=(_,_)=>Text=w.DocumentTitle;
        w.WebMessageReceived+=Message;
        keys.Message+=(s,d1,d2)=>{
            if(!IsDisposed&&IsHandleCreated)try{BeginInvoke((Action)(()=>{if(!IsDisposed&&web.CoreWebView2!=null)web.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(new{midi=new[]{s,d1,d2}}));}));}catch(InvalidOperationException){}
        };
        #if LITE_EDITION
        w.Navigate("https://forma.local/index.html?lite=1");
#else
        w.Navigate("https://forma.local/index.html");
#endif
        web.Focus();
#if FORMA_VERIFY
        if(testing) await Test();
#endif
    }
#if FORMA_VERIFY
    async Task Test(){
        var w=web.CoreWebView2;
        try{
            using var plug=new Instrument();
            var meta=await plug.Call(new{op="load",path="test-vst"});
            var rendered=await plug.Call(new{op="render",duration=0.25,bpm=120,events=new double[][]{[.05,144,61,103],[.15,128,61,0]}});
            byte[] data=Convert.FromBase64String(rendered.GetProperty("pcm").GetString()!);
            var on=BitConverter.ToInt16(data,4410*4);
            var off=BitConverter.ToInt16(data,8820*4);
            var before=BitConverter.ToInt16(data,1000*4);
            File.WriteAllText("plugin.json",JsonSerializer.Serialize(new{meta,frames=data.Length/4,on,off,before,passed=on!=0&&off==0&&before==0&&data.Length==44100}));
        }catch(Exception e){File.WriteAllText("plugin.json",JsonSerializer.Serialize(new{error=e.ToString()}));}
        for(int i=0;i<300;i++){await Task.Delay(150); if(await w.ExecuteScriptAsync("window.ready===true")=="true")break;}
        var test=Path.GetFullPath("verify.js");
        if(File.Exists(test))await w.ExecuteScriptAsync(File.ReadAllText(test));
        for(int i=0;i<600;i++){
            await Task.Delay(100);
            var shot=JsonSerializer.Deserialize<string>(await w.ExecuteScriptAsync("window.shot||''"));
            if(!string.IsNullOrEmpty(shot)&&Regex.IsMatch(shot,"^[a-z0-9_-]+$")){
                using(var f=File.Create(shot+".png"))await w.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,f);
                await w.ExecuteScriptAsync("window.shot=null");
            }
            if(await w.ExecuteScriptAsync("!!window.done")=="true")break;
        }
        File.WriteAllText("results.json",await w.ExecuteScriptAsync("({errors:window.errors, ready:window.ready,results:window.results,body:document.body.innerText.slice(0,600)})"));
        Close();
    }
#endif
    void Index(string path){
        if(!Directory.Exists(path))return;
        try{
            var options=new EnumerationOptions{RecurseSubdirectories=true,IgnoreInaccessible=true,AttributesToSkip=FileAttributes.ReparsePoint|FileAttributes.System|FileAttributes.Hidden};
            foreach(var file in Directory.EnumerateFiles(path,"*",options)){
                if(samples.Count>=50000)break;
                if(audioExt.Contains(Path.GetExtension(file))) samples.TryAdd(file,file);
            }
        }catch(IOException){}catch(UnauthorizedAccessException){}
    }
    object[] Library(){
        var arr=new List<object>();int i=0;
        foreach(var f in samples.Values){
            arr.Add(new {id=i++,name=Path.GetFileNameWithoutExtension(f),folder=Path.GetFileName(Path.GetDirectoryName(f)),ext=Path.GetExtension(f)[1..].ToUpperInvariant()});
        }
        return arr.ToArray();
    }
    async Task<object> Read(string file){
        if(new FileInfo(file).Length>180*1024*1024)throw new Exception("Choose a file smaller than 180 MB.");
        return new{name=Path.GetFileName(file),data=Convert.ToBase64String(await File.ReadAllBytesAsync(file))};
    }
    static string? Pick(string filter,string title,string? dir=null){
        using var dlg=new OpenFileDialog{Title=title,Filter=filter,RestoreDirectory=true};
        if(dir!=null&&Directory.Exists(dir))dlg.InitialDirectory=dir;
        return dlg.ShowDialog(Form.ActiveForm)==DialogResult.OK?dlg.FileName:null;
    }
    async void Message(object? sender,CoreWebView2WebMessageReceivedEventArgs e){
        if(!e.Source.StartsWith("https://forma.local/"))return;
        using var json=JsonDocument.Parse(e.WebMessageAsJson);
        var j=json.RootElement;
        int id=j.GetProperty("id").GetInt32();
        string Str(string field)=>j.GetProperty(field).GetString()??"";
        void Reply(object? value,string? error=null){
            if(!IsDisposed&&web.CoreWebView2!=null)
                web.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(new{id,value,error}));
        }
        try{
            await Task.Yield();
            if(IsDisposed)return;
            switch(Str("cmd")){
#if FORMA_VERIFY
                case "pluginFixture":{
                    if(!testing)throw new Exception("Verification disabled.");
                    var instance3=new Instrument();string instanceToken=Guid.NewGuid().ToString("N");
                    try{
                        var metadata=await instance3.Call(new{op="load",path="fixture.vst3"});
                        plugins[instanceToken]=instance3;Reply(new{meta=metadata,token=instanceToken});
                    }catch{instance3.Dispose();throw;}
                    break;
                }
                case "resize":
                    if(testing)ClientSize=new Size(j.GetProperty("w").GetInt32(),j.GetProperty("h").GetInt32());
                    Reply(true);break;
#endif
                case "banks":Reply(banks.Where(b=>File.Exists(BankLocation(b.Value))).Select(b=>Path.GetFileNameWithoutExtension(b.Key)).ToArray());break;
                case "tile":TileWindows();Reply(true);break;
                case "catalogue":{
                    string? folder=null;
                    if(j.TryGetProperty("browse",out var browse)&&browse.GetBoolean()){
                        using var dlg=new FolderBrowserDialog{Description="Choose a local VST instrument folder",UseDescriptionForTitle=true};
                        if(dlg.ShowDialog(this)!=DialogResult.OK){Reply(null);break;}
                        folder=dlg.SelectedPath;
                    }
                    string? remove=j.TryGetProperty("remove",out var root)?root.GetString():null;
                    Reply(await Task.Run(()=>Catalogue(folder,remove)));break;
                }
                case "midiDevices":Reply(new{ports=KeyboardIn.Ports(),active=keys.Active});break;
                case "midiOpen":keys.Open(j.GetProperty("port").GetInt32());Reply(keys.Active);break;
                case "dirty": changed=j.GetProperty("value").GetBoolean();Reply(true);break;
                case "init":{
                    Index(Path.Combine(AppContext.BaseDirectory,"Library","Game Audio"));
                    string documents=Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
                    roots.Add(Path.Combine(documents,"Image-Line"));
                    foreach(string path in new[]{Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86)}){
                        string il=Path.Combine(path,"Image-Line");
                        if(Directory.Exists(il))foreach(var dir in Directory.GetDirectories(il,"FL Studio*")) roots.Add(Path.Combine(dir,"Data","Patches","Packs"));
                    }
                    var list=Path.Combine(appData,"folders.txt");
                    if(File.Exists(list)) foreach(string dir in File.ReadAllLines(list))if(Path.IsPathFullyQualified(dir)&&!dir.StartsWith(@"\\"))roots.Add(dir);
                    foreach(var dir in roots)Index(dir);
                    object? open=null;
                    if(!testing && args.Length==1&&File.Exists(args[0])&&new[]{".mid",".midi",".forma",".flp",".fsc",".zip",".sf2",".voice"}.Contains(Path.GetExtension(args[0]).ToLowerInvariant())) open=await Read(args[0]);
                    Reply(new{items=Library(),open});break;
                }
                case "folder":{
                    using var dlg=new FolderBrowserDialog{Description="Choose a local sample folder or FL Studio Packs",UseDescriptionForTitle=true};
                    if(dlg.ShowDialog(this)!=DialogResult.OK){Reply(null);break;}
                    roots.Add(dlg.SelectedPath);Index(dlg.SelectedPath);
                    File.WriteAllLines(Path.Combine(appData,"folders.txt"),roots.Where(Directory.Exists));
                    Reply(Library());break;
                }
                case "factory":{
                    string sound=Str("key");
                    if(!new[]{"scene-0","scene-1","scene-2","scene-3","scene-4","scene-5","scene-6","scene-7","break","rush","funk","chords","piano","live","bit","bass","disco","neon","punch","chip","air","crystal","arcade","click","cat","sky","turbo","castle","beam","coin","jump","portal","explode","power","hurt","sword","bubble"}.Contains(sound))throw new Exception("Unknown factory sample.");
                    using var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("Forma.Packs."+sound+(sound=="piano"?".sf2":".wav"))??throw new Exception("Factory samples require the Full edition.");
                    using var buffer=new MemoryStream();await stream.CopyToAsync(buffer);
                    Reply(Convert.ToBase64String(buffer.ToArray()));break;
                }
                case "sample": Reply(await Read(samples.Values.ElementAt(j.GetProperty("item").GetInt32())));break;
                case "release":{
                    if(plugins.Remove(Str("token"),out var instance))await Task.Run(instance.Dispose);
                    Reply(true);break;
                }
                case "open":{
                    string filter=Str("kind") switch{
                        "sound"=>"Audio, SoundFont or OpenFludio instrument|*.wav;*.mp3;*.ogg;*.oga;*.flac;*.aac;*.m4a;*.voice;*.sf2",
                        "font"=>"SoundFont 2 banks|*.sf2",
                        "fl"=>"FL Studio projects and scores|*.flp;*.fsc;*.zip",
                        "audio"=>"Audio samples|*.wav;*.mp3;*.ogg;*.oga;*.flac;*.aac;*.m4a",
                        "midi"=>"MIDI files|*.mid;*.midi",
                        _=>"All supported projects|*.forma;*.mid;*.midi;*.flp;*.fsc;*.zip|FL Studio projects|*.flp;*.fsc;*.zip|OpenFludio projects|*.forma|MIDI files|*.mid;*.midi"
                    };
                    var path=Pick(filter,"Open in OpenFludio");Reply(path==null?null:await Read(path));break;
                }
                case "chunk":{
                    string key=Str("key");
                    if(!transfers.TryGetValue(key,out var stream))transfers[key]=stream=new();
                    if(stream.Length>700_000_000){transfers.Remove(key);stream.Dispose();throw new Exception("Export is too large. Try a shorter region.");}
                    stream.Write(Convert.FromBase64String(Str("data")));Reply(true);break;
                }
                case "stem":{
                    var key=Str("key");
                    if(!transfers.Remove(key,out var audio))throw new Exception("No audio to package.");
                    using(audio){
                        if(!stemFiles.TryGetValue(key,out var pack)){
                            var output=new MemoryStream();
                            pack=(output,new ZipArchive(output,ZipArchiveMode.Create,true));
                            stemFiles.Add(key,pack);
                        }
                        if(pack.bytes.Length+audio.Length>600_000_000)throw new Exception("Stem bundle too large. Solo fewer tracks.");
                        string name=string.Concat(Str("name").Split(Path.GetInvalidFileNameChars())).Trim().TrimEnd('.');
                        if(name.Length>72)name=name[..72];
                        string number=j.GetProperty("num").GetInt32().ToString("00");
                        using(var output=pack.zip.CreateEntry(number+" "+name+".wav",CompressionLevel.NoCompression).Open()){
                            audio.Position=0;await audio.CopyToAsync(output);
                        }
                    }
                    Reply(true);break;
                }
                case "finishStems":{
                    var key=Str("key");
                    if(!stemFiles.Remove(key,out var pack))throw new Exception("No stems to save.");
                    pack.zip.Dispose();transfers.Add(key,pack.bytes);Reply(true);break;
                }
                case "cancelStems":{
                    var key=Str("key");
                    if(stemFiles.Remove(key,out var pack)){pack.zip.Dispose();pack.bytes.Dispose();}
                    if(transfers.Remove(key,out var tmp))tmp.Dispose();Reply(true);break;
                }
                case "save":{
                    if(!transfers.Remove(Str("key"),out var bytes))throw new Exception("No file to save.");
                    using(bytes){
                        string ext=Str("ext");
                        if(!new[]{"mid","wav","forma","voice","zip"}.Contains(ext))throw new Exception("Invalid format");
                        string name=string.Concat(Str("name").Split(Path.GetInvalidFileNameChars())).Trim().TrimEnd('.');
                        using var dlg=new SaveFileDialog{Filter=$"OpenFludio • {ext.ToUpperInvariant()}|*.{ext}",FileName=name+"."+ext,DefaultExt=ext,OverwritePrompt=true,AddExtension=true,RestoreDirectory=true};
                        string destination;
#if FORMA_VERIFY
                        if(testing)destination=Path.GetFullPath("test-save."+ext);
                        else
#endif
                        {
                            if(dlg.ShowDialog(this)!=DialogResult.OK){Reply(false);break;}
                            destination=dlg.FileName;
                        }
                        if(!Path.GetExtension(destination).Equals("."+ext,StringComparison.OrdinalIgnoreCase))throw new Exception("Keep the ."+ext+" extension.");
                        string temp=destination+"."+Guid.NewGuid().ToString("N")+".tmp";
                        try{await using(var f=File.Create(temp)){bytes.Position=0;await bytes.CopyToAsync(f);}
                            File.Move(temp,destination,true);}
                        finally{if(File.Exists(temp))File.Delete(temp);}
                        Reply(true);
                    }break;
                }
                case "plugin":{
                    string? path=null;
                    if(j.TryGetProperty("catalogId",out var cat)&&cat.ValueKind==JsonValueKind.String){
                        lock(pluginFiles)pluginFiles.TryGetValue(cat.GetString()!,out path);
                        if(path==null||!File.Exists(path))throw new Exception("Instrument moved. Refresh the plugin browser.");
                    }
                    if(path==null)path=Pick("Windows instruments (*.dll, *.vst3)|*.dll;*.vst3","Choose a trusted VST instrument",Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonProgramFiles),"VST2"));
                    if(path==null){Reply(null);break;}
                    if(new FileInfo(path).Length>800000000)throw new Exception("Select a plugin under 800 MB.");
                    if(MessageBox.Show(this,"Load "+path+"?\n\nOnly open a plugin you trust. It runs native code with your account's permissions.","Load instrument",MessageBoxButtons.YesNo,MessageBoxIcon.Warning)!=DialogResult.Yes){Reply(null);break;}
                    var p=new Instrument(Instrument.NeedsBridge(path));string token=Guid.NewGuid().ToString("N");
                    try{var meta=await p.Call(new{op="load",path});plugins[token]=p;Reply(new{token,meta});}catch{p.Dispose();throw;}break;
                }
                case "vst":{
                    if(!plugins.TryGetValue(Str("token"),out var p))throw new Exception("Reconnect this instrument from the Plugins tab.");
                    var result=await p.Call(j.GetProperty("request"));Reply(result);break;
                }
                default:throw new Exception("Unknown operation");
            }
        }catch(Exception ex){Reply(null,ex.Message);}
    }
}
