#if FORMA_VERIFY
using System.Runtime.InteropServices;
namespace Forma;

// In-process instrument for exercising the Windows VST3 ABI without loading a third-party binary.
internal sealed unsafe partial class Plugin3 {
    static nint testFrame,testView;
    [UnmanagedCallersOnly] static nint TestView(nint self,byte* name)=>testView;
    [UnmanagedCallersOnly] static int TestFrame(nint self,nint frame){testFrame=frame;return 0;}
    [UnmanagedCallersOnly] static int TestRect(nint self,ViewRect* rect){
        rect->right=300;rect->bottom=180;return 0;
    }
    [UnmanagedCallersOnly] static int TestAttach(nint self,nint parent,byte* platform){
        if(parent==0||testFrame==0||Marshal.PtrToStringAnsi((nint)platform)!="HWND")return 1;
        ViewRect rect=new(){right=300,bottom=180};
        return ((delegate* unmanaged<nint,nint,ViewRect*,int>)Fn(testFrame,3))(testFrame,self,&rect);
    }
    static nint testComponent,testProcessor,testController;
    static float testGate;
    static double testVolume;

    void StartFixture(){
        testVolume=1;testGate=0;
        var ok=(nint)(delegate* unmanaged<nint,nint,int>)&TestOk;
        var module=ServiceFor(Component,ok,ok,ok,ok,
            (nint)(delegate* unmanaged<nint,int,int,int>)&TestCount,
            (nint)(delegate* unmanaged<nint,int,int,int,int*,int>)&TestBus,
            ok,(nint)(delegate* unmanaged<nint,int,int,int,byte,int>)&TestActivate,ok);
        module->api[0]=(nint)(delegate* unmanaged<nint,Guid*,nint*,int>)&TestInterfaces;
        testComponent=(nint)module;
        testProcessor=(nint)ServiceFor(Processor,ok,ok,ok,ok,ok,ok,
            (nint)(delegate* unmanaged<nint,Process*,int>)&TestBlock);
        testController=(nint)ServiceFor(Controller,ok,ok,ok,ok,ok,
            (nint)(delegate* unmanaged<nint,int>)&TestOne,
            (nint)(delegate* unmanaged<nint,int,Param*,int>)&TestInfo,
            ok,ok,ok,ok,
            (nint)(delegate* unmanaged<nint,uint,double>)&TestValue,
            (nint)(delegate* unmanaged<nint,uint,double,int>)&TestUpdate,ok,
            (nint)(delegate* unmanaged<nint,byte*,nint>)&TestView);
        testView=(nint)ServiceFor(Unknown,ok,
            (nint)(delegate* unmanaged<nint,nint,byte*,int>)&TestAttach,ok,ok,ok,ok,
            (nint)(delegate* unmanaged<nint,ViewRect*,int>)&TestRect,ok,ok,
            (nint)(delegate* unmanaged<nint,nint,int>)&TestFrame);
        factory=(nint)ServiceFor(Unknown,ok,
            (nint)(delegate* unmanaged<nint,int>)&TestOne,
            (nint)(delegate* unmanaged<nint,int,byte*,int>)&TestClass,
            (nint)(delegate* unmanaged<nint,Guid*,Guid*,nint*,int>)&TestCreate);
        StartComponent();
    }
    [UnmanagedCallersOnly] static int TestOk(nint self,nint value)=>0;
    [UnmanagedCallersOnly] static int TestOne(nint self)=>1;
    [UnmanagedCallersOnly] static int TestActivate(nint self,int kind,int dir,int bus,byte on)=>0;
    [UnmanagedCallersOnly] static int TestCount(nint self,int kind,int dir)=>kind==1||dir==1?1:0;
    [UnmanagedCallersOnly] static int TestBus(nint self,int kind,int dir,int bus,int* info){
        info[2]=2;return 0;
    }
    [UnmanagedCallersOnly] static int TestClass(nint self,int index,byte* meta){
        new Span<byte>(meta,116).Clear();
        "Audio Module Class"u8.CopyTo(new Span<byte>(meta+20,32));
        "Test synth"u8.CopyTo(new Span<byte>(meta+52,64));return 0;
    }
    [UnmanagedCallersOnly] static int TestCreate(nint self,Guid* id,Guid* type,nint* output){
        *output=testComponent;return 0;
    }
    [UnmanagedCallersOnly] static int TestInterfaces(nint self,Guid* type,nint* output){
        *output=*type==Controller?testController:*type==Processor?testProcessor:0;
        return *output==0?1:0;
    }
    [UnmanagedCallersOnly] static int TestInfo(nint self,int index,Param* info){
        info->id=42;"Gain".AsSpan().CopyTo(new Span<char>(info->title,128));return 0;
    }
    [UnmanagedCallersOnly] static double TestValue(nint self,uint id)=>testVolume;
    [UnmanagedCallersOnly] static int TestUpdate(nint self,uint id,double value)=>id==42?0:1;
    [UnmanagedCallersOnly] static int TestBlock(nint self,Process* data){
        nint events=data->events,parameters=data->parameters;
        if(Call(parameters,3)>0){
            nint queue=((delegate* unmanaged<nint,int,nint>)Fn(parameters,4))(parameters,0);
            if(Call(queue,3)!=42)return 1;
            double v=0;int frame=0;
            if(((delegate* unmanaged<nint,int,int*,double*,int>)Fn(queue,5))(queue,0,&frame,&v)!=0)return 1;
            testVolume=v;
        }
        int count=Call(events,3),start=0;
        for(int i=0;i<=count;i++){
            Note note=default;
            if(i<count&&((delegate* unmanaged<nint,int,Note*,int>)Fn(events,4))(events,i,&note)!=0)return 1;
            int stop=i==count?data->samples:note.offset;
            while(start<stop){
                data->outs->data[0][start]=data->outs->data[1][start]=(float)(testVolume*testGate);start++;
            }
            if(i<count)testGate=note.type==1?0:note.velocity;
        }
        return 0;
    }
}
#endif
