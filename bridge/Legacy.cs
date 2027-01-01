using System;
using System.IO;
using System.Text;
using System.Drawing;
using System.Threading;
using System.Windows.Forms;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;
using System.Globalization;
using System.Collections;
using System.Diagnostics;
using Map=System.Collections.Generic.Dictionary<string,object>;

// x86 companion for legacy Windows VST2 instruments. Messages are private inherited streams.
internal sealed unsafe class Legacy {
    [StructLayout(LayoutKind.Sequential)] struct Effect {
        public int magic;
        public IntPtr dispatch,proc,write,read;
        public int programs,parameters,inputs,outputs,flags;
        public IntPtr r1,r2;
        public int delay,quality,io;
        public float scale;
        public IntPtr obj,user;
        public int unique,version;
        public IntPtr replace;
    }
    [StructLayout(LayoutKind.Sequential)] struct Clock {
        public double position,rate,ns,ppq,tempo,bar,cycleStart,cycleEnd;
        public int num,den,offset,unit,next,flags;
    }
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr Entry(Callback cb);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr Callback(IntPtr effect,int op,int index,int value,IntPtr ptr,float opt);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void ProcessBlock(IntPtr effect,float** ins,float** outs,int count);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate float ReadParameter(IntPtr fx,int index);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void WriteParameter(IntPtr fx,int index,float value);
    int ParameterCount(){return fx.read==IntPtr.Zero||fx.write==IntPtr.Zero?0:Math.Min(2048,Math.Max(0,fx.parameters));}
    string ParamText(int op,int i){
        byte* text=stackalloc byte[256];Clear(text,256);Send(op,i,ptr:(IntPtr)text);text[255]=0;
        return Marshal.PtrToStringAnsi((IntPtr)text).Trim();
    }
    object Parameters(){
        var rows=new List<object>();
        if(ParameterCount()==0)return rows;
        var get=DelegateFor<ReadParameter>(fx.read);
        for(int i=0;i<ParameterCount();i++){
            float v=get(instance,i);
            if(!float.IsNaN(v)&&!float.IsInfinity(v))
                rows.Add(new{index=i,name=ParamText(8,i),display=ParamText(7,i),units=ParamText(6,i),value=Math.Min(1,Math.Max(0,v))});
        }
        return rows;
    }
    [DllImport("kernel32",CharSet=CharSet.Unicode,SetLastError=true)]static extern IntPtr LoadLibraryEx(string path,IntPtr h,uint flags);
    [DllImport("kernel32",CharSet=CharSet.Ansi,ExactSpelling=true)]static extern IntPtr GetProcAddress(IntPtr lib,string name);
    [DllImport("kernel32")]static extern bool FreeLibrary(IntPtr dll);
    static T DelegateFor<T>(IntPtr p){return (T)(object)Marshal.GetDelegateForFunctionPointer(p,typeof(T));}
    static void Clear(byte* p,int n){for(int i=0;i<n;++i)p[i]=0;}
    const int size=512,rate=44100;
    Callback host,dispatch;ProcessBlock process;IntPtr lib,instance;
    Clock* clock;Effect fx;Form window;System.Windows.Forms.Timer timer;string title;
    bool running;
    IntPtr Host(IntPtr e,int op,int index,int value,IntPtr ptr,float opt){
        switch(op){
            case 1:return (IntPtr)2400;
            case 7:return (IntPtr)clock;
            case 15:if(window!=null&&index>0&&value>0&&index<5000&&value<5000)window.ClientSize=new Size(index,value);return (IntPtr)1;
            case 16:return (IntPtr)rate;
            case 17:return (IntPtr)size;
            case 23:return (IntPtr)(running?4:1);
            case 32:case 33:if(ptr!=IntPtr.Zero)Marshal.Copy(Encoding.ASCII.GetBytes("Forma\0"),0,ptr,6);return (IntPtr)1;
            case 34:return (IntPtr)1000;
            case 37:string id=Marshal.PtrToStringAnsi(ptr);return (IntPtr)((id=="sendVstEvents"||id=="sendVstMidiEvent"||id=="sendVstTimeInfo"||id=="sizeWindow")?1:0);
            case 38:return (IntPtr)1;
        }
        return IntPtr.Zero;
    }
    IntPtr Send(int op,int i=0,int arg=0,IntPtr ptr=default(IntPtr),float val=0){return dispatch(instance,op,i,arg,ptr,val);}
    object Load(string path){
        if(lib!=IntPtr.Zero||!Path.IsPathRooted(path)||!path.EndsWith(".dll",StringComparison.OrdinalIgnoreCase))throw new Exception("Choose a local x86 VST2 instrument.");
        clock=(Clock*)Marshal.AllocHGlobal(sizeof(Clock));*clock=new Clock();clock->rate=rate;clock->tempo=120;clock->num=4;clock->den=4;clock->flags=0x2e00;
        lib=LoadLibraryEx(path,IntPtr.Zero,0x1100);
        if(lib==IntPtr.Zero)throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
        IntPtr fn=GetProcAddress(lib,"VSTPluginMain");if(fn==IntPtr.Zero)fn=GetProcAddress(lib,"main");
        if(fn==IntPtr.Zero)throw new Exception("A VST2 instrument entry was not found.");
        host=Host;instance=DelegateFor<Entry>(fn)(host);
        if(instance==IntPtr.Zero)throw new Exception("The plugin could not start.");
        fx=*(Effect*)instance;
        if(fx.magic!=0x56737450)throw new Exception("This is not a VST2 instrument.");
        dispatch=DelegateFor<Callback>(fx.dispatch);Send(0);fx=*(Effect*)instance;
        if(fx.inputs<0||fx.outputs<1||fx.outputs>128||fx.inputs>128)throw new Exception("Unsupported channel layout.");
        process=DelegateFor<ProcessBlock>(fx.replace!=IntPtr.Zero?fx.replace:fx.proc);
        Send(10,val:rate);Send(11,arg:size);Send(12,arg:1);
        byte* buffer=stackalloc byte[260];Clear(buffer,260);Send(45,ptr:(IntPtr)buffer);
        title=Marshal.PtrToStringAnsi((IntPtr)buffer);
        if(String.IsNullOrEmpty(title))title=Path.GetFileNameWithoutExtension(path);
        return new{name=title,format="VST2",parameters=ParameterCount(),editor=(fx.flags&1)!=0,programs=Math.Max(0,Math.Min(4096,fx.programs)),x86=true};
    }
    void Edit(){
        if(window!=null){window.Activate();return;}
        window=new Form{Text=title+"  •  OpenFludio 32",ClientSize=new Size(650,430),StartPosition=FormStartPosition.CenterScreen,MaximizeBox=false};
        window.Show();Send(14,ptr:window.Handle);
        short* rect=null;Send(13,ptr:(IntPtr)(&rect));
        if(rect!=null&&rect[3]>rect[1]&&rect[2]>rect[0])window.ClientSize=new Size(rect[3]-rect[1],rect[2]-rect[0]);
        timer=new System.Windows.Forms.Timer{Interval=45};
        timer.Tick+=delegate{if(!running)Send(19);};timer.Start();
        window.FormClosing+=delegate{timer.Dispose();Send(15);window=null;};
    }
    struct Event { public int time,value; }
    object Render(Map request){
        int frames=checked((int)Math.Ceiling(Convert.ToDouble(request["duration"])*rate));
        if(frames<1||frames>rate*600)throw new Exception("Render up to 10 minutes at a time.");
        var list=new List<Event>();
        foreach(object raw in (IEnumerable)request["events"]){
            var it=(IList)raw;
            list.Add(new Event{time=(int)Math.Round(Convert.ToDouble(it[0])*rate),value=Convert.ToInt32(it[1])|(Convert.ToInt32(it[2])<<8)|(Convert.ToInt32(it[3])<<16)});
        }
        list.Sort((a,b)=>a.time!=b.time?a.time.CompareTo(b.time):a.value.CompareTo(b.value));
        int ins=Math.Max(2,fx.inputs),count=ins+Math.Max(2,fx.outputs),capacity=Math.Max(32,list.Count);
        float** buffers=stackalloc float*[count];int bufLen=count*size*4;
        byte* audio=(byte*)Marshal.AllocHGlobal(bufLen);byte* ev=(byte*)Marshal.AllocHGlobal(8+36*capacity);
        try{
            Clear(ev,8+36*capacity);
            for(int i=0;i<count;i++)buffers[i]=((float*)audio)+i*size;
            byte[] data=new byte[frames*4];int k=0;
            clock->tempo=Convert.ToDouble(request["bpm"]);clock->flags=0x2e03;running=true;
            Send(12,arg:0);Send(12,arg:1);Send(71);
            fixed(byte* pcm=data){
                for(int pos=0;pos<frames;pos+=size){
                    int len=Math.Min(size,frames-pos);int n=0;
                    clock->position=pos;clock->ppq=pos*clock->tempo/(60*rate);clock->bar=Math.Floor(clock->ppq/4)*4;
                    while(k<list.Count&&list[k].time<pos+len){
                        var e=list[k++];int* midi=(int*)(ev+8+4*capacity+32*n);
                        midi[0]=1;midi[1]=32;midi[2]=Math.Max(0,e.time-pos);midi[6]=e.value;
                        ((IntPtr*)(ev+8))[n++]=(IntPtr)midi;
                    }
                    *(int*)ev=n;if(n>0)Send(25,ptr:(IntPtr)ev);
                    Clear(audio,bufLen);process(instance,buffers,buffers+ins,len);
                    for(int i=0;i<len;i++)for(int c=0;c<2;c++)((short*)pcm)[2*(pos+i)+c]=(short)(32767*Math.Max(-1f,Math.Min(1f,buffers[ins+c%fx.outputs][i])));
                    clock->flags=0x2e02;
                }
            }
            Send(72);clock->flags=0x2e00;return new{pcm=Convert.ToBase64String(data),rate=rate};
        }finally{Marshal.FreeHGlobal((IntPtr)audio);Marshal.FreeHGlobal((IntPtr)ev);running=false;}
    }
    object Execute(Map j){
        string op=Convert.ToString(j["op"]);
#if FORMA_VERIFY
        if(op=="probe"){
            clock=(Clock*)Marshal.AllocHGlobal(sizeof(Clock));*clock=new Clock();clock->rate=rate;
            fx.outputs=2;
            int hit=-1,from=0;float level=0;
            dispatch=delegate(IntPtr e,int opcode,int idx,int value,IntPtr ptr,float opt){
                if(opcode==25){
                    int** a=(int**)ptr;
                    if(*(int*)ptr!=1)throw new Exception("event count");
                    int* evt=a[2];
                    hit=evt[6];from=evt[2];
                }
                return IntPtr.Zero;
            };
            process=delegate(IntPtr e,float** inp,float** output,int count){
                for(int i=0;i<count;i++){
                    if(hit!=-1&&i==from){level=(hit&255)==144?.5f:0f;hit=-1;}
                    output[0][i]=level;output[1][i]=-level;
                }
            };
            return Render(j);
        }
#endif
        if(op=="check")return new{bits=IntPtr.Size*8,size=sizeof(Effect),eventsOffset=2*IntPtr.Size};
        if(op=="load")return Load((string)j["path"]);
        if(dispatch==null)throw new Exception("Choose an instrument first.");
        if(op=="parameters")return Parameters();
        if(op=="update"){
            if(ParameterCount()==0)throw new Exception("No parameters.");
            var write=DelegateFor<WriteParameter>(fx.write);
            foreach(object item in (IEnumerable)j["values"]){
                var row=(IList)item;int i=Convert.ToInt32(row[0]);float v=Convert.ToSingle(row[1]);
                if(i<0||i>=ParameterCount()||float.IsNaN(v)||float.IsInfinity(v))throw new Exception("Invalid parameter.");
                write(instance,i,Math.Min(1,Math.Max(0,v)));
            }
            return true;
        }
        if(op=="edit"){Edit();return true;}
        if(op=="program"){int i=Convert.ToInt32(j["index"]);if(i>=0&&i<fx.programs)Send(2,arg:i);return true;}
        if(op=="render")return Render(j);
        throw new Exception("Unknown instrument operation.");
    }
    void Close(){
        if(window!=null)window.Close();
        if(dispatch!=null){Send(12,arg:0);Send(1);}
        if(lib!=IntPtr.Zero)FreeLibrary(lib);
        if(clock!=null)Marshal.FreeHGlobal((IntPtr)clock);GC.KeepAlive(host);
    }
    [STAThread] static void Main(){
        var plugin=new Legacy();
        var input=new StreamReader(Console.OpenStandardInput(),Encoding.UTF8);
        var output=new StreamWriter(Console.OpenStandardOutput(),new UTF8Encoding(false)){AutoFlush=true};
        var json=new JavaScriptSerializer{MaxJsonLength=Int32.MaxValue};
        var ui=new Control();ui.CreateControl();
        var thread=new Thread(delegate(){
            string line;
            while((line=input.ReadLine())!=null){
                string text="";
                ui.Invoke(new Action(delegate(){
                    try{text=json.Serialize(plugin.Execute(json.Deserialize<Map>(line)));}
                    catch(Exception ex){text=json.Serialize(new{error=ex.Message});}
                }));output.WriteLine(text);
            }
            ui.BeginInvoke(new Action(Application.ExitThread));
        });
        Application.Idle+=delegate{if(thread.ThreadState==System.Threading.ThreadState.Unstarted)thread.Start();};
        Application.Run();plugin.Close();ui.Dispose();
    }
}
