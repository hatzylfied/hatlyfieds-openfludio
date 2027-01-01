using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;

namespace Forma;

// VST3 instrument worker for Windows x64. No SDK binaries are distributed.
// One module per helper process, one controller and one 32-bit sample stream.
// ABI reference https://github.com/steinbergmedia/vst3_pluginterfaces
internal sealed unsafe partial class Plugin3 : IInstrument
{
    const int Rate=44100, Block=512;
    static readonly Guid Unknown=new("00000000-0000-0000-C000-000000000046");
    static readonly Guid Component=new("E831FF31-F2D5-4301-928E-BBEE25697802");
    static readonly Guid Processor=new("42043F99-B7DA-453C-A569-E79D9AAEC33D");
    static readonly Guid Controller=new("DCD7BBE3-7742-448D-A874-AACC979C759E");
    static readonly Guid Connection=new("70A4156F-6E6E-4026-9891-48BFAA60D8D1");
    static readonly Guid Host=new("58E595CC-DB2D-4969-8B6A-AF8C36A664E5");
    static readonly Guid EventList=new("3A2C4214-3463-49FE-B2C4-F397B9695A44");
    static readonly Guid Changes=new("A4779663-0BB6-4A56-B443-84A8466FEB9D");
    static readonly Guid Queue=new("01263A18-ED07-4F6F-98C9-D3564686F9BA");

    [StructLayout(LayoutKind.Sequential)] struct Setup { public int mode,size,max; public double rate; }
    [StructLayout(LayoutKind.Sequential)] struct Bus { public int channels; public ulong silence; public float** data; }
    [StructLayout(LayoutKind.Sequential)] struct Process {
        public int mode,size,samples,inCount,outCount;
        public Bus* ins,outs;
        public nint parameters,outParameters,events,outEvents,context;
    }
    [StructLayout(LayoutKind.Explicit, Size=48)] struct Note {
        [FieldOffset(4)] public int offset;
        [FieldOffset(8)] public double ppq;
        [FieldOffset(18)] public ushort type;
        [FieldOffset(24)] public short channel;
        [FieldOffset(26)] public short pitch;
        [FieldOffset(28)] public float offVelocity;
        [FieldOffset(32)] public int offId;
        [FieldOffset(32)] public float velocity;
        [FieldOffset(40)] public int onId;
    }
    [StructLayout(LayoutKind.Sequential)] struct Service {
        public nint* api;
        public Guid supported;
        public int count;
        public void* data;
        public uint tag;
        public double value;
    }
    [StructLayout(LayoutKind.Sequential)] struct Param {
        public uint id;
        public fixed char title[128],abbrev[128],unit[128];
        public int steps;
        public double initial;
        public int unitId,flags;
    }
    record Control(uint Id,string Title,string Unit,int Steps);
    readonly List<Control> controls=new();
    readonly Dictionary<uint,double> pending=new();
    readonly List<nint> resources=new();
    nint module,factory,component,processor,controller,sender,receiver;
    bool moduleStarted,initialized,separate,active;
    int[] inputChannels=[],outputChannels=[];
    string title="Instrument";
    Service* host;
    Service* events;
    Service* changes;
    Service** queues;

    static nint Fn(nint obj,int slot)=> (*(nint**)obj)[slot];
    static int Call(nint obj,int slot)=>((delegate* unmanaged<nint,int>)Fn(obj,slot))(obj);
    static int Pass(nint obj,int slot,nint argument)=>((delegate* unmanaged<nint,nint,int>)Fn(obj,slot))(obj,argument);
    static nint Query(nint obj,Guid id){
        nint result=0;
        int hr=((delegate* unmanaged<nint,Guid*,nint*,int>)Fn(obj,0))(obj,&id,&result);
        return hr==0?result:0;
    }
    static void Check(int status,string step){
        if(status!=0)throw new Exception($"VST3 could not {step} (0x{status:X8}).");
    }
    nint Create(Guid id,Guid requested){
        nint obj=0;
        int hr=((delegate* unmanaged<nint,Guid*,Guid*,nint*,int>)Fn(factory,6))(factory,&id,&requested,&obj);
        return hr==0?obj:0;
    }

    // Services are borrowed by the plug-in. Their lifetime covers initialization,
    // rendering and both component terminations in this single-instance worker.
    [UnmanagedCallersOnly] static int Request(Service* s,Guid* id,nint* output){
        if(output==null)return unchecked((int)0x80004003);
        *output=0;
        if(id==null||(*id!=Unknown&&*id!=s->supported))return unchecked((int)0x80004002);
        *output=(nint)s;return 0;
    }
    [UnmanagedCallersOnly] static int Retain(Service* s)=>2;
    [UnmanagedCallersOnly] static int Release(Service* s)=>1;
    [UnmanagedCallersOnly] static int HostName(Service* s,char* name){
        if(name==null)return 1;
        "OpenFludio\0".AsSpan().CopyTo(new Span<char>(name,128));return 0;
    }
    [UnmanagedCallersOnly] static int NoInstance(Service* s,Guid* id,Guid* iid,nint* obj){
        if(obj!=null)*obj=0;return unchecked((int)0x80004002);
    }
    [UnmanagedCallersOnly] static int Count(Service* s)=>s->count;
    [UnmanagedCallersOnly] static int Retrieve(Service* s,int index,Note* note){
        if(note==null||index<0||index>=s->count)return 1;
        *note=((Note*)s->data)[index];return 0;
    }
    [UnmanagedCallersOnly] static int RejectEvent(Service* s,Note* note)=>1;
    [UnmanagedCallersOnly] static nint GetQueue(Service* s,int index)=>
        (uint)index<(uint)s->count?((nint*)s->data)[index]:0;
    [UnmanagedCallersOnly] static nint NoQueue(Service* s,uint* id,int* index)=>0;
    [UnmanagedCallersOnly] static uint QueueId(Service* s)=>s->tag;
    [UnmanagedCallersOnly] static int GetPoint(Service* s,int index,int* offset,double* value){
        if(index!=0||offset==null||value==null)return 1;
        *offset=0;*value=s->value;return 0;
    }
    [UnmanagedCallersOnly] static int NoPoint(Service* s,int offset,double value,int* index)=>1;
    void* Allocate(int size){
        var memory=NativeMemory.AllocZeroed((nuint)size);
        resources.Add((nint)memory);return memory;
    }
    Service* ServiceFor(Guid id,params nint[] calls){
        var s=(Service*)Allocate(sizeof(Service));
        s->api=(nint*)Allocate((calls.Length+3)*sizeof(nint));s->supported=id;
        s->api[0]=(nint)(delegate* unmanaged<Service*,Guid*,nint*,int>)&Request;
        s->api[1]=(nint)(delegate* unmanaged<Service*,int>)&Retain;
        s->api[2]=(nint)(delegate* unmanaged<Service*,int>)&Release;
        for(int i=0;i<calls.Length;i++)s->api[i+3]=calls[i];
        return s;
    }
    void InitializeServices(){
        host=ServiceFor(Host,(nint)(delegate* unmanaged<Service*,char*,int>)&HostName,
          (nint)(delegate* unmanaged<Service*,Guid*,Guid*,nint*,int>)&NoInstance);
        events=ServiceFor(EventList,(nint)(delegate* unmanaged<Service*,int>)&Count,
          (nint)(delegate* unmanaged<Service*,int,Note*,int>)&Retrieve,
          (nint)(delegate* unmanaged<Service*,Note*,int>)&RejectEvent);
        changes=ServiceFor(Changes,(nint)(delegate* unmanaged<Service*,int>)&Count,
          (nint)(delegate* unmanaged<Service*,int,nint>)&GetQueue,
          (nint)(delegate* unmanaged<Service*,uint*,int*,nint>)&NoQueue);
        queues=(Service**)Allocate(2048*sizeof(nint));
        changes->data=queues;
    }
    void ConfigureChanges(){
        changes->count=0;
        foreach(var pair in pending){
            int i=changes->count++;
            if(queues[i]==null)queues[i]=ServiceFor(Queue,
                (nint)(delegate* unmanaged<Service*,uint>)&QueueId,
                (nint)(delegate* unmanaged<Service*,int>)&Count,
                (nint)(delegate* unmanaged<Service*,int,int*,double*,int>)&GetPoint,
                (nint)(delegate* unmanaged<Service*,int,double,int*,int>)&NoPoint);
            queues[i]->tag=pair.Key;queues[i]->value=pair.Value;queues[i]->count=1;
        }
    }

    public Plugin3(string path){
        if(!Environment.Is64BitProcess)throw new Exception("VST3 requires 64-bit Windows.");
        InitializeServices();
        try{
#if FORMA_VERIFY
            if(path=="fixture.vst3"){StartFixture();return;}
#endif
            if(!Path.IsPathFullyQualified(path)||!path.EndsWith(".vst3",StringComparison.OrdinalIgnoreCase))
                throw new Exception("Select a local VST3 module.");
            module=NativeLibrary.Load(path,typeof(Plugin3).Assembly,
                DllImportSearchPath.UseDllDirectoryForDependencies|DllImportSearchPath.SafeDirectories);
            if(!NativeLibrary.TryGetExport(module,"GetPluginFactory",out var entry))
                throw new Exception("This file does not export a VST3 factory.");
            if(NativeLibrary.TryGetExport(module,"InitDll",out var init)){
                if(((delegate* unmanaged<byte>)init)()==0)throw new Exception("VST3 initialization failed.");
                moduleStarted=true;
            }
            factory=((delegate* unmanaged<nint>)entry)();
            if(factory==0)throw new Exception("The VST3 factory could not start.");
            StartComponent();
        }catch{Dispose();throw;}
    }
    void StartComponent(){
        int classes=Math.Clamp(Call(factory,4),0,4096);
        byte* meta=stackalloc byte[116];
        for(int i=0;i<classes;i++){
            int status=((delegate* unmanaged<nint,int,byte*,int>)Fn(factory,5))(factory,i,meta);
            if(status!=0||Encoding.ASCII.GetString(meta+20,32).TrimEnd('\0').Split('\0')[0]!="Audio Module Class")continue;
            component=Create(*(Guid*)meta,Component);
            if(component==0)continue;
            title=Encoding.UTF8.GetString(meta+52,64).Split('\0')[0];break;
        }
        if(component==0)throw new Exception("No VST3 instrument component found.");
        Check(Pass(component,3,(nint)host),"initialize the instrument");initialized=true;
        processor=Query(component,Processor);
        if(processor==0)throw new Exception("VST3 processor unavailable.");
        Check(Pass(processor,5,0),"use 32-bit floating-point audio");
        if(BusCount(1,0)<1)throw new Exception("Select an instrument with a note input. Insert effects are unsupported.");
        ConnectController();
        inputChannels=InspectBuses(0);outputChannels=InspectBuses(1);
        if(outputChannels.Length==0)throw new Exception("VST3 instrument has no audio output.");
        Activate(1,0,0,true);Activate(0,1,0,true);
        Setup setup=new(){max=Block,rate=Rate};
        Check(Pass(processor,7,(nint)(&setup)),"set up processing");
        Check(Pass(component,11,1),"activate the component");active=true;
    }
    void ConnectController(){
        controller=Query(component,Controller);
        if(controller==0){
            Guid id=default;
            if(Pass(component,5,(nint)(&id))!=0)return;
            controller=Create(id,Controller);
            if(controller==0)return;
            if(Pass(controller,3,(nint)host)!=0){Call(controller,2);controller=0;return;}
            separate=true;
            sender=Query(component,Connection);receiver=Query(controller,Connection);
            if(sender!=0&&receiver!=0){Pass(sender,3,receiver);Pass(receiver,3,sender);}
        }
        RegisterHandler();
        int count=Math.Clamp(Call(controller,8),0,2048);
        for(int i=0;i<count;i++){
            Param info=default;
            int status=((delegate* unmanaged<nint,int,Param*,int>)Fn(controller,9))(controller,i,&info);
            if(status!=0||(info.flags&2)!=0)continue;
            controls.Add(new(info.id,new string(info.title,0,128).Split('\0')[0],
               new string(info.unit,0,128).Split('\0')[0],Math.Max(0,info.steps)));
        }
    }
    int BusCount(int kind,int dir)=>((delegate* unmanaged<nint,int,int,int>)Fn(component,7))(component,kind,dir);
    void Activate(int kind,int dir,int bus,bool enabled)=>
        ((delegate* unmanaged<nint,int,int,int,byte,int>)Fn(component,10))(component,kind,dir,bus,(byte)(enabled?1:0));
    int[] InspectBuses(int dir){
        int count=BusCount(0,dir);
        if(count<0||count>64)throw new Exception("Unsupported VST3 bus count.");
        var sizes=new int[count];
        int* bus=stackalloc int[80];
        for(int i=0;i<count;i++){
            Check(((delegate* unmanaged<nint,int,int,int,int*,int>)Fn(component,8))(component,0,dir,i,bus),"read channel layout");
            sizes[i]=bus[2];
            if(sizes[i]<1||sizes[i]>32)throw new Exception("Unsupported VST3 channel count.");
        }
        return sizes;
    }
    public object Info()=>new{name=title,editor=controller!=0,programs=0,parameters=controls.Count,format="VST3"};
    public void Program(int index)=>throw new Exception("Use the instrument parameters.");

    public void Update(int index,double value){
        if((uint)index>=(uint)controls.Count)throw new Exception("Unknown VST3 parameter.");
        var id=controls[index].Id;
        var set=(delegate* unmanaged<nint,uint,double,int>)Fn(controller,15);
        Check(set(controller,id,value),"change this parameter");
        lock(pending)pending[id]=value;
    }
    public object Parameters(){
        var rows=new List<object>();
        for(int i=0;i<controls.Count;i++){
            var c=controls[i];
            double v=((delegate* unmanaged<nint,uint,double>)Fn(controller,14))(controller,c.Id);
            if(double.IsFinite(v))rows.Add(new{index=i,name=c.Title,value=Math.Clamp(v,0,1),steps=c.Steps,units=c.Unit});
        }
        return rows;
    }

    [StructLayout(LayoutKind.Sequential,Size=128)] struct Timeline {
        public uint state;
        public double rate;
        public long position,time,continuous;
        public double ppq,bar,cycleStart,cycleEnd,tempo;
        public int numerator,denominator;
    }
    static void FillBuses(Bus* buses,int[] channels,float** pointers,bool input){
        for(int i=0;i<channels.Length;i++){
            int n=channels[i];
            buses[i]=new(){channels=n,data=pointers,silence=input?(1UL<<n)-1:0};
            pointers+=n;
        }
    }
    public object Render(JsonElement request){
        int frames=checked((int)Math.Ceiling(request.GetProperty("duration").GetDouble()*Rate));
        if(frames<1||frames>Rate*600)throw new Exception("Render 10 minutes or less at once.");
        double bpm=request.GetProperty("bpm").GetDouble();
        var notes=new List<(int frame,Note evt)>();
        foreach(var row in request.GetProperty("events").EnumerateArray()){
            var status=row[1].GetInt32();
            int type=status&240;if(type!=144&&type!=128)continue;
            var at=row[0].GetDouble();
            int frame=checked((int)Math.Round(at*Rate));
            if(frame<0||frame>=frames)continue;
            float velocity=Math.Clamp(row[3].GetSingle()/127f,0,1);
            Note note=new(){ppq=at*bpm/60,channel=(short)(status&15),pitch=(short)Math.Clamp(row[2].GetInt32(),0,127)};
            if(type==144&&velocity>0){note.velocity=velocity;note.onId=-1;}
            else{note.type=1;note.offId=-1;note.offVelocity=velocity;}
            notes.Add((frame,note));
        }
        notes.Sort((a,b)=>a.frame!=b.frame?a.frame.CompareTo(b.frame):b.evt.type.CompareTo(a.evt.type));
        lock(pending){ReadController();ConfigureChanges();pending.Clear();}
        var pcm=new byte[frames*4];
        int nin=inputChannels.Sum(),n=nin+outputChannels.Sum();
        Bus* ins=stackalloc Bus[inputChannels.Length];
        Bus* outs=stackalloc Bus[outputChannels.Length];
        float** buffers=stackalloc float*[n];
        var storage=new float[n*Block];
        var batch=new Note[Math.Max(1,notes.Count)];
        Timeline timeline=new(){state=0x2e02,rate=Rate,tempo=bpm,numerator=4,denominator=4};
        Process data=new(){
            inCount=inputChannels.Length,outCount=outputChannels.Length,
            ins=nin==0?null:ins,outs=outs,events=(nint)events,parameters=(nint)changes,context=(nint)(&timeline)
        };
        fixed(Note* messages=batch)fixed(float* mem=storage)fixed(byte* dest=pcm){
            for(int i=0;i<n;i++)buffers[i]=mem+i*Block;
            FillBuses(ins,inputChannels,buffers,true);
            FillBuses(outs,outputChannels,buffers+nin,false);
            events->data=messages;
            Check(Pass(processor,8,1),"start processing");
            try{
                int k=0;
                for(int pos=0;pos<frames;pos+=Block){
                    int len=Math.Min(Block,frames-pos);
                    data.samples=len;events->count=0;
                    while(k<notes.Count&&notes[k].frame<pos+len){
                        var e=notes[k++];e.evt.offset=e.frame-pos;
                        messages[events->count++]=e.evt;
                    }
                    timeline.position=pos;timeline.ppq=pos*bpm/(60*Rate);timeline.bar=Math.Floor(timeline.ppq/4)*4;
                    Array.Clear(storage);
                    for(int i=0;i<data.outCount;i++)outs[i].silence=0;
                    Check(Pass(processor,9,(nint)(&data)),"render instrument audio");
                    changes->count=0;
                    for(int i=0;i<len;i++)for(int c=0;c<2;c++){
                        float sample=buffers[nin+c%outputChannels[0]][i];
                        ((short*)dest)[2*(pos+i)+c]=(short)(32767*Math.Clamp(sample,-1,1));
                    }
                }
            }finally{
                Pass(processor,8,0);
                events->data=null;events->count=changes->count=0;
            }
        }
        return new{pcm=Convert.ToBase64String(pcm),rate=Rate};
    }
    public void Dispose(){
        editor?.Close();
        if(controller!=0&&current==this){Pass(controller,16,0);current=null;}
        if(active)Pass(component,11,0);
        if(sender!=0&&receiver!=0){Pass(sender,4,receiver);Pass(receiver,4,sender);}
        if(sender!=0)Call(sender,2);
        if(receiver!=0)Call(receiver,2);
        if(controller!=0){if(separate)Call(controller,4);Call(controller,2);}
        if(processor!=0)Call(processor,2);
        if(component!=0){if(initialized)Call(component,4);Call(component,2);}
        if(factory!=0)Call(factory,2);
        if(module!=0){
            if(moduleStarted&&NativeLibrary.TryGetExport(module,"ExitDll",out var exit))((delegate* unmanaged<byte>)exit)();
            NativeLibrary.Free(module);
        }
        foreach(var p in resources)NativeMemory.Free((void*)p);
        resources.Clear();
    }
}
