using System.Runtime.InteropServices;
using System.Diagnostics;
using System.Text.Json;
using System.Text;
using System.Windows.Forms;

namespace Forma;

internal sealed class Instrument:IDisposable {
    readonly Process proc;
    readonly SemaphoreSlim busy=new(1,1);
    public static bool NeedsBridge(string path){
        using var r=new BinaryReader(File.OpenRead(path));
        if(r.ReadUInt16()!=0x5a4d)throw new Exception("Choose a Windows VST instrument.");
        r.BaseStream.Position=60;int offset=r.ReadInt32();
        if(offset<0||offset>r.BaseStream.Length-6)throw new Exception("Incomplete VST file.");
        r.BaseStream.Position=offset;
        if(r.ReadUInt32()!=0x4550)throw new Exception("Invalid Windows plugin.");
        ushort machine=r.ReadUInt16();
        if(machine!=0x014c&&machine!=0x8664)throw new Exception("Unsupported instrument architecture.");
        if(machine==0x014c&&path.EndsWith(".vst3",StringComparison.OrdinalIgnoreCase))throw new Exception("VST3 requires an x64 build.");
        return machine==0x014c;
    }
    public Instrument(bool x86=false){
        string host=x86?Path.Combine(AppContext.BaseDirectory,"OpenFludio32.exe"):Environment.ProcessPath!;
        if(!File.Exists(host))throw new Exception("Keep OpenFludio32.exe next to OpenFludio for 32-bit instruments.");
        proc=Process.Start(new ProcessStartInfo(host,"--instrument"){
            RedirectStandardInput=true,RedirectStandardOutput=true,UseShellExecute=false,
            StandardInputEncoding=new UTF8Encoding(false),StandardOutputEncoding=new UTF8Encoding(false),CreateNoWindow=true})!;
    }
    public async Task<JsonElement> Call(object request){
        await busy.WaitAsync();
        try{
            if(proc.HasExited)throw new Exception("The plugin exited. Load it again.");
            await proc.StandardInput.WriteLineAsync(JsonSerializer.Serialize(request));
            var line=await proc.StandardOutput.ReadLineAsync().WaitAsync(TimeSpan.FromMinutes(3));
            if(line==null)throw new Exception("Plugin stopped responding. Check the instrument architecture and manufacturer requirements.");
            using var json=JsonDocument.Parse(line);
            if(json.RootElement.ValueKind==JsonValueKind.Object&&json.RootElement.TryGetProperty("error",out var err))throw new Exception(err.GetString());
            return json.RootElement.Clone();
        }catch(TimeoutException){Dispose();throw new Exception("The instrument timed out.");}
        finally{busy.Release();}
    }
    public void Dispose(){
        try{if(!proc.HasExited){proc.StandardInput.Close();if(!proc.WaitForExit(600))proc.Kill();}}catch{}proc.Dispose();
    }
}

internal static class VstWorker{
    public static void Run(){
        using var input=new StreamReader(Console.OpenStandardInput(),Encoding.UTF8);
        using var output=new StreamWriter(Console.OpenStandardOutput(),new UTF8Encoding(false)){AutoFlush=true};
        using var app=new ApplicationContext();
        using var timer=new System.Windows.Forms.Timer(){Interval=15};
        IInstrument? vst=null;bool waiting=false;
        timer.Tick+=async (_,_)=>{
            if(waiting)return;
            waiting=true;
            try{
                var line=await input.ReadLineAsync();
                if(line==null){app.ExitThread();return;}
                using var msg=JsonDocument.Parse(line);
                var j=msg.RootElement;
                object result;
                switch(j.GetProperty("op").GetString()){
                    case "load":
                        if(vst!=null)throw new Exception("Already loaded");
                        var path=j.GetProperty("path").GetString()!;
                        vst=path.EndsWith(".vst3",StringComparison.OrdinalIgnoreCase)?new Plugin3(path):new Vst(path);
                        result=vst.Info();break;
                    case "parameters":result=vst!.Parameters();break;
                    case "update":
                        foreach(var p in j.GetProperty("values").EnumerateArray().Take(2048)){
                            double v=p[1].GetDouble();
                            if(double.IsFinite(v))vst!.Update(p[0].GetInt32(),Math.Clamp(v,0,1));
                        }
                        result=true;break;
                    case "edit":vst!.Edit();result=true;break;
                    case "program":vst!.Program(j.GetProperty("index").GetInt32());result=true;break;
                    case "render":result=vst!.Render(j);break;
                    default:throw new Exception("Unknown plugin operation");
                }
                output.WriteLine(JsonSerializer.Serialize(result));
            }catch(Exception e){output.WriteLine(JsonSerializer.Serialize(new{error=e.Message}));}
            finally{waiting=false;}
        };
        timer.Start();
        Application.Run(app);
        vst?.Dispose();
    }
}
internal interface IInstrument : IDisposable {
    object Info();
    void Edit();
    void Program(int index);
    object Parameters();
    void Update(int index,double value);
    object Render(JsonElement request);
}
internal unsafe class Vst:IInstrument {
    [StructLayout(LayoutKind.Sequential)] struct Effect{
        public int magic;
        public nint dispatcher,process,setParam,getParam;
        public int programs,parameters,inputs,outputs,flags;
        public nint reserved1,reserved2;
        public int latency,quality,io;
        public float ratio;
        public nint obj,user;
        public int id,version;
        public nint replace;
    }
    [StructLayout(LayoutKind.Sequential)] struct Clock{
        public double position,rate,nanos,ppq,tempo,bar,cycleStart,cycleEnd;
        public int numerator,denominator,offset,frameRate,nextClock,flags;
    }
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate nint Callback(nint fx,int op,int index,nint value,nint ptr,float opt);
    readonly Callback callback;
    readonly nint library;
    readonly Effect* fx;
    readonly Clock* time;
    const int block=512,rate=44100;
    readonly string fileName;
    Form? editor;
    System.Windows.Forms.Timer? refresher;
    bool running;
    nint Host(nint effect,int op,int index,nint value,nint ptr,float opt){
        switch(op){
            case 1:return 2400;
            case 7:return (nint)time;
            case 15:if(editor!=null&&index>0&&value>0&&index<5000&&value<5000)editor.ClientSize=new Size(index,(int)value);return 1;
            case 16:return rate;
            case 17:return block;
            case 23:return running?4:1;
            case 32:case 33:if(ptr!=0)Marshal.Copy("Forma\0"u8.ToArray(),0,ptr,6);return 1;
            case 34:return 1000;
            case 37:return Marshal.PtrToStringAnsi(ptr) is "sendVstEvents" or "sendVstMidiEvent" or "sendVstTimeInfo" or "sizeWindow"?1:0;
            case 38:return 1;
            default:return 0;
        }
    }
    nint Dispatch(int op,int i=0,nint val=0,nint ptr=0,float f=0)=>((delegate* unmanaged[Cdecl]<Effect*,int,int,nint,nint,float,nint>)fx->dispatcher)(fx,op,i,val,ptr,f);
    public Vst(string path){
        fileName=Path.GetFileNameWithoutExtension(path);
        time=(Clock*)NativeMemory.AllocZeroed((nuint)sizeof(Clock));
        time->rate=rate;time->tempo=120;time->numerator=4;time->denominator=4;time->flags=0x2e00;
        nint entry;
#if FORMA_VERIFY
        if(path=="test-vst")entry=(nint)(delegate* unmanaged[Cdecl]<nint,Effect*>)&TestEntry;
        else
#endif
        {
        if(!path.EndsWith(".dll",StringComparison.OrdinalIgnoreCase)||!Path.IsPathFullyQualified(path))throw new Exception("Select a 64-bit instrument DLL.");
        library=NativeLibrary.Load(path,typeof(Vst).Assembly,DllImportSearchPath.UseDllDirectoryForDependencies|DllImportSearchPath.SafeDirectories);
        if(!NativeLibrary.TryGetExport(library,"VSTPluginMain",out entry)&&!NativeLibrary.TryGetExport(library,"main",out entry))throw new Exception("This DLL has no VST2 entry point. Native FL plugins must run inside FL Studio.");
        }
        callback=Host;
        fx=((delegate* unmanaged[Cdecl]<nint,Effect*>)entry)(Marshal.GetFunctionPointerForDelegate(callback));
        if(fx==null||fx->magic!=0x56737450)throw new Exception("Not a compatible VST instrument.");
        Dispatch(0);
        if(fx->inputs<0||fx->inputs>128||fx->outputs<1||fx->outputs>128||(fx->replace==0&&fx->process==0))throw new Exception("Unsupported VST channel layout.");
        Dispatch(10,f:rate);Dispatch(11,val:block);Dispatch(12,val:1);
    }
    public object Info(){
        byte* s=stackalloc byte[256];new Span<byte>(s,256).Clear();Dispatch(45,ptr:(nint)s);
        string name=Marshal.PtrToStringAnsi((nint)s)??"";
        return new{name=string.IsNullOrWhiteSpace(name)?fileName:name,format="VST2",parameters=ParameterCount(),editor=(fx->flags&1)!=0,programs=Math.Clamp(fx->programs,0,4096)};
    }
    int ParameterCount()=>fx->getParam==0||fx->setParam==0 ? 0 : Math.Clamp(fx->parameters,0,2048);
    string Text(int op,int i){
        byte* s=stackalloc byte[256];new Span<byte>(s,256).Clear();
        Dispatch(op,i,ptr:(nint)s);s[255]=0;
        return Marshal.PtrToStringAnsi((nint)s)?.Trim()??"";
    }
    public object Parameters(){
        var rows=new List<object>();
        for(int i=0;i<ParameterCount();i++){
            float v=((delegate* unmanaged[Cdecl]<Effect*,int,float>)fx->getParam)(fx,i);
            if(!float.IsFinite(v))continue;
            rows.Add(new{index=i,name=Text(8,i),display=Text(7,i),units=Text(6,i),value=Math.Clamp(v,0,1)});
        }
        return rows;
    }
    public void Update(int index,double value){
        if(index<0||index>=ParameterCount())throw new Exception("Unknown parameter.");
        ((delegate* unmanaged[Cdecl]<Effect*,int,float,void>)fx->setParam)(fx,index,(float)value);
    }
    public void Program(int index){if(index>=0&&index<fx->programs)Dispatch(2,val:index);}
    public void Edit(){
        if(editor!=null){editor.Activate();return;}
        editor=new Form(){Text=fileName+"  •  OpenFludio",ClientSize=new Size(850,540),StartPosition=FormStartPosition.CenterScreen,MaximizeBox=false};
        editor.Show();
        Dispatch(14,ptr:editor.Handle);
        short* rect=null;Dispatch(13,ptr:(nint)(&rect));
        if(rect!=null&&rect[3]>rect[1]&&rect[2]>rect[0])editor.ClientSize=new Size(rect[3]-rect[1],rect[2]-rect[0]);
        refresher=new(){Interval=40};refresher.Tick+=(_,_)=>{if(!running)Dispatch(19);};refresher.Start();
        editor.FormClosing+=(_,_)=>{refresher.Dispose();Dispatch(15);editor=null;};
    }
    public object Render(JsonElement j){
        int frames=(int)Math.Ceiling(j.GetProperty("duration").GetDouble()*rate);
        if(frames<1||frames>rate*600)throw new Exception("Use a plugin region shorter than 10 minutes.");
        var list=new List<(int frame,int message)>();
        foreach(var evt in j.GetProperty("events").EnumerateArray()){
            list.Add(((int)Math.Round(evt[0].GetDouble()*rate),evt[1].GetInt32()|(evt[2].GetInt32()<<8)|(evt[3].GetInt32()<<16)));
        }
        list.Sort((a,b)=>a.frame!=b.frame?a.frame.CompareTo(b.frame):a.message.CompareTo(b.message));
        time->tempo=j.GetProperty("bpm").GetDouble();time->flags=0x2e03;time->position=time->ppq=time->bar=0;
        int nin=Math.Max(2,fx->inputs),nout=Math.Max(2,fx->outputs),count=nin+nout;
        float** buffers=stackalloc float*[count];
        byte* mem=(byte*)NativeMemory.AllocZeroed((nuint)(count*block*4));
        for(int i=0;i<count;i++)buffers[i]=((float*)mem)+i*block;
        var pcm=new byte[frames*4];
        int capacity=Math.Max(32,list.Count);
        byte* events=(byte*)NativeMemory.AllocZeroed((nuint)(16+capacity*40));
        try{
            running=true;
            Dispatch(12,val:0);Dispatch(12,val:1);Dispatch(71);
            int k=0;
            fixed(byte* audio=pcm){
                for(int pos=0;pos<frames;pos+=block){
                    int len=Math.Min(block,frames-pos);
                    time->position=pos;time->ppq=pos*time->tempo/(60*rate);time->bar=Math.Floor(time->ppq/4)*4;
                    int ne=0;
                    while(k<list.Count&&list[k].frame<pos+len){
                        var e=list[k++];int* midi=(int*)(events+16+capacity*8+32*ne);
                        midi[0]=1;midi[1]=32;midi[2]=Math.Max(0,e.frame-pos);midi[6]=e.message;
                        ((nint*)(events+16))[ne++]=(nint)midi;
                    }
                    *(int*)events=ne;if(ne>0)Dispatch(25,ptr:(nint)events);
                    new Span<byte>(mem,count*block*4).Clear();
                    ((delegate* unmanaged[Cdecl]<Effect*,float**,float**,int,void>)(fx->replace!=0?fx->replace:fx->process))(fx,buffers,buffers+nin,len);
                    for(int i=0;i<len;i++)for(int c=0;c<2;c++){
                        float s=buffers[nin+(c%fx->outputs)][i];
                        ((short*)audio)[(pos+i)*2+c]=(short)(32767*Math.Clamp(s,-1f,1f));
                    }
                    time->flags=0x2e02;
                }
            }
            Dispatch(72);time->flags=0x2e00;
            return new{pcm=Convert.ToBase64String(pcm),rate};
        }finally{NativeMemory.Free(events);NativeMemory.Free(mem);running=false;}
    }
    public void Dispose(){
        editor?.Close();Dispatch(12,val:0);Dispatch(1);NativeMemory.Free(time);if(library!=0)NativeLibrary.Free(library);
        GC.KeepAlive(callback);
    }
#if FORMA_VERIFY
    [UnmanagedCallersOnly(CallConvs=new[]{typeof(System.Runtime.CompilerServices.CallConvCdecl)})]
    static float TestGet(Effect* instance,int i)=>instance->ratio;
    [UnmanagedCallersOnly(CallConvs=new[]{typeof(System.Runtime.CompilerServices.CallConvCdecl)})]
    static void TestSet(Effect* instance,int i,float v)=>instance->ratio=v;
    static int gateAt=-1,gateValue=0;
    static float gate;
    [UnmanagedCallersOnly(CallConvs=new[]{typeof(System.Runtime.CompilerServices.CallConvCdecl)})]
    static Effect* TestEntry(nint callback){
        var host=(delegate* unmanaged[Cdecl]<nint,int,int,nint,nint,float,nint>)callback;
        if(host(0,1,0,0,0,0)!=2400||host(0,16,0,0,0,0)!=44100)return null;
        Effect* effect=(Effect*)NativeMemory.AllocZeroed((nuint)sizeof(Effect));
        effect->parameters=1;
        effect->getParam=(nint)(delegate* unmanaged[Cdecl]<Effect*,int,float>)&TestGet;
        effect->setParam=(nint)(delegate* unmanaged[Cdecl]<Effect*,int,float,void>)&TestSet;
        effect->ratio=1;
        effect->magic=0x56737450;effect->outputs=2;effect->programs=1;
        effect->dispatcher=(nint)(delegate* unmanaged[Cdecl]<Effect*,int,int,nint,nint,float,nint>)&TestDispatch;
        effect->replace=(nint)(delegate* unmanaged[Cdecl]<Effect*,float**,float**,int,void>)&TestProcess;
        return effect;
    }
    [UnmanagedCallersOnly(CallConvs=new[]{typeof(System.Runtime.CompilerServices.CallConvCdecl)})]
    static nint TestDispatch(Effect* instance,int op,int i,nint value,nint ptr,float f){
        if(op==8)Marshal.Copy("Gain\0"u8.ToArray(),0,ptr,5);
        if(op==45)Marshal.Copy("Test instrument\0"u8.ToArray(),0,ptr,16);
        if(op==25){
            int* note=(int*)((nint*)ptr)[2];
            if(note[0]==1&&note[1]==32){gateAt=note[2];gateValue=(note[6]&255)==144?note[6]>>16:0;}
        }
        if(op==1)NativeMemory.Free(instance);
        return 1;
    }
    [UnmanagedCallersOnly(CallConvs=new[]{typeof(System.Runtime.CompilerServices.CallConvCdecl)})]
    static void TestProcess(Effect* instance,float** inputs,float** outputs,int length){
        for(int i=0;i<length;i++){if(i==gateAt)gate=gateValue/127f;outputs[0][i]=outputs[1][i]=gate*instance->ratio;}
        gateAt=-1;
    }
#endif
}
