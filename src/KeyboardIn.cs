using System.Runtime.InteropServices;
namespace Forma;
internal sealed class KeyboardIn : IDisposable{
    [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]
    struct Caps{
        public ushort manufacturer,model;
        public uint version;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=32)] public string name;
        public uint support;
    }
    delegate void Callback(nint handle,uint msg,nint user,nuint data,nuint when);
    [DllImport("winmm")]static extern uint midiInGetNumDevs();
    [DllImport("winmm",CharSet=CharSet.Unicode)]static extern uint midiInGetDevCapsW(nuint device,out Caps data,uint size);
    [DllImport("winmm")]static extern uint midiInOpen(out nint handle,uint device,Callback cb,nint user,uint flags);
    [DllImport("winmm")]static extern uint midiInStart(nint h);
    [DllImport("winmm")]static extern uint midiInStop(nint h);
    [DllImport("winmm")]static extern uint midiInReset(nint h);
    [DllImport("winmm")]static extern uint midiInClose(nint h);
    readonly Callback callback;
    nint handle;
    public event Action<int,int,int>? Message;
    public int Active{get;private set;}=-1;
    public static string[] Ports(){
        var v=new List<string>();
        for(uint i=0;i<midiInGetNumDevs();i++)v.Add(midiInGetDevCapsW(i,out var c,(uint)Marshal.SizeOf<Caps>())==0?c.name:"Input "+(i+1));
        return v.ToArray();
    }
    public KeyboardIn(){
        callback=(h,msg,user,data,when)=>{
            if(msg!=0x3c3||h!=handle)return;
            int k=(int)data&0xf0;
            if(k==128||k==144||k==176)Message?.Invoke(k,((int)data>>8)&127,((int)data>>16)&127);
        };
    }
    public void Open(int port){
        Dispose();if(port<0)return;
        if(port>=midiInGetNumDevs()||midiInOpen(out handle,(uint)port,callback,0,0x30000)!=0)throw new Exception("Cannot open this MIDI input. Close other apps using it and try again.");
        if(midiInStart(handle)!=0){Dispose();throw new Exception("Cannot start this MIDI input.");}
        Active=port;
    }
    public void Dispose(){
        if(handle==0)return;
        var h=handle;handle=0;Active=-1;midiInStop(h);midiInReset(h);midiInClose(h);GC.KeepAlive(callback);
    }
}
