using System.Runtime.InteropServices;
namespace Forma;

internal sealed unsafe partial class Plugin3 {
    // Every native plug-in runs in its own process. UI callbacks stay on the worker's STA.
    static Plugin3? current;
    nint frame,view;
    Form? editor;
    bool attached,resizing;
    [StructLayout(LayoutKind.Sequential)] struct ViewRect {
        public int left,top,right,bottom;
        public Size Size=>new(right-left,bottom-top);
        public bool Valid=>Size.Width is >0 and <=8192&&Size.Height is >0 and <=8192;
    }
    void RegisterHandler(){
        current=this;
        var edge=(nint)(delegate* unmanaged<nint,uint,int>)&EditBoundary;
        var handler=ServiceFor(new Guid("93A0BEA3-0BD0-45DB-8E89-0B0CC1E46AC6"),
            edge,(nint)(delegate* unmanaged<nint,uint,double,int>)&Edited,edge,
            (nint)(delegate* unmanaged<nint,int,int>)&Restart);
        frame=(nint)ServiceFor(new Guid("367FAF01-AFA9-4693-8D4D-A2A0ED0882A3"),
            (nint)(delegate* unmanaged<nint,nint,ViewRect*,int>)&Resize);
        Pass(controller,16,(nint)handler);
    }
    [UnmanagedCallersOnly] static int EditBoundary(nint s,uint id)=>0;
    [UnmanagedCallersOnly] static int Edited(nint s,uint id,double value){
        var plugin=current;
        if(plugin==null||!double.IsFinite(value))return 1;
        lock(plugin.pending){
        if(plugin.pending.Count>=2048&&!plugin.pending.ContainsKey(id))return 1;
        plugin.pending[id]=Math.Clamp(value,0,1);
        }
        return 0;
    }
    [UnmanagedCallersOnly] static int Restart(nint s,int flags){
        // A plug-in can ask for a parameter refresh after changing its native preset.
        if(current!=null&&(flags&4)!=0)current.refreshNeeded=true;
        return 0;
    }
    bool refreshNeeded;
    void ReadController(){
        if(!refreshNeeded||controller==0)return;
        refreshNeeded=false;
        pending.Clear();
        foreach(var c in controls){
            double value=((delegate* unmanaged<nint,uint,double>)Fn(controller,14))(controller,c.Id);
            if(double.IsFinite(value))pending[c.Id]=Math.Clamp(value,0,1);
        }
    }
    [UnmanagedCallersOnly] static int Resize(nint s,nint caller,ViewRect* rect){
        var plugin=current;
        if(plugin==null||caller!=plugin.view||rect==null||!rect->Valid||plugin.resizing)return 1;
        try{
            plugin.resizing=true;
            if(plugin.editor==null||plugin.editor.IsDisposed)return 1;
            plugin.editor.ClientSize=rect->Size;
            return Pass(plugin.view,10,(nint)rect);
        }catch{return 1;}finally{plugin.resizing=false;}
    }
    public void Edit(){
        if(controller==0)throw new Exception("No VST3 editor was supplied.");
        if(editor!=null){editor.Activate();return;}
        fixed(byte* name="editor\0"u8)
            view=((delegate* unmanaged<nint,byte*,nint>)Fn(controller,17))(controller,name);
        if(view==0)throw new Exception("No native editor. Try Parameters instead.");
        try{
            fixed(byte* hwnd="HWND\0"u8){
                Check(Pass(view,3,(nint)hwnd),"open a Windows editor");
                editor=new Form{Text=title+"  •  OpenFludio",ClientSize=new Size(780,480),
                  StartPosition=FormStartPosition.CenterScreen,MaximizeBox=false,FormBorderStyle=FormBorderStyle.FixedSingle};
                editor.FormClosing+=(_,_)=>DetachEditor();
                Pass(view,12,frame);
                ViewRect initial=default;
                if(Pass(view,9,(nint)(&initial))==0&&initial.Valid)editor.ClientSize=initial.Size;
                Check(((delegate* unmanaged<nint,nint,byte*,int>)Fn(view,4))(view,editor.Handle,hwnd),"attach the native editor");
                attached=true;
                if(Pass(view,9,(nint)(&initial))==0&&initial.Valid){
                    editor.ClientSize=initial.Size;
                    Pass(view,10,(nint)(&initial));
                }
                editor.Show();
            }
        }catch{
            var broken=editor;
            DetachEditor();broken?.Dispose();throw;
        }
    }
    void DetachEditor(){
        if(view==0)return;
        if(attached)Call(view,5);
        attached=false;Pass(view,12,0);Call(view,2);
        view=0;editor=null;
    }
}
