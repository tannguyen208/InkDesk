using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

// The magnification control, unlike fullscreen magnification, can exclude InkDesk.
// All HWND operations run on its own message-pumping STA thread.
sealed class DesktopMagnifier : IDisposable {
  [StructLayout(LayoutKind.Sequential)] struct Transform {
    public float a,b,c,d,e,f,g,h,i;
  }
  delegate bool EnumWindow(IntPtr window,IntPtr data);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumWindow callback,IntPtr data);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window,out uint process);
  [DllImport("user32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern IntPtr CreateWindowEx(int extended,string name,string title,int style,int x,int y,int width,int height,IntPtr parent,IntPtr menu,IntPtr instance,IntPtr parameter);
  [DllImport("user32.dll",SetLastError=true)] static extern bool SetLayeredWindowAttributes(IntPtr window,uint color,byte alpha,uint flags);
  [DllImport("user32.dll",SetLastError=true)] static extern bool SetWindowPos(IntPtr window,IntPtr after,int x,int y,int width,int height,uint flags);
  [DllImport("Magnification.dll",SetLastError=true)] static extern bool MagSetWindowTransform(IntPtr window,ref Transform transform);
  [DllImport("Magnification.dll",SetLastError=true)] static extern bool MagSetWindowSource(IntPtr window,Win.Rect source);
  [DllImport("Magnification.dll",SetLastError=true)] static extern bool MagSetWindowFilterList(IntPtr window,int mode,int count,IntPtr[] windows);
  [DllImport("user32.dll",SetLastError=true)] static extern bool SetWindowDisplayAffinity(IntPtr window,uint affinity);
  [DllImport("user32.dll",SetLastError=true)] static extern bool GetWindowDisplayAffinity(IntPtr window,out uint affinity);
  [DllImport("dwmapi.dll")] static extern int DwmFlush();
  [DllImport("user32.dll")] static extern bool InvalidateRect(IntPtr window,IntPtr rect,bool erase);
  sealed class Host : Form {
    protected override bool ShowWithoutActivation {get{return true;}}
    protected override CreateParams CreateParams {get{CreateParams cp=base.CreateParams;cp.ExStyle|=0x80000|0x20|0x80|0x08000000;return cp;}}
  }
  Host host;
  IntPtr control;
  readonly Thread thread;
  readonly int owner,width,height,left,top;
  readonly IntPtr overlay;
  Win.Rect currentSource;
  Exception failure;
  bool filterUnsupported;
  public string IsolationMode {get;private set;}
  public DesktopMagnifier(int ownerId,Win.Rect bounds,IntPtr overlayWindow){
    owner=ownerId;left=bounds.left;top=bounds.top;width=bounds.right-left;height=bounds.bottom-top;overlay=overlayWindow;
    using(ManualResetEvent ready=new ManualResetEvent(false)){
      thread=new Thread(delegate(){
        try{
          host=new Host {FormBorderStyle=FormBorderStyle.None,ShowInTaskbar=false,StartPosition=FormStartPosition.Manual,AutoScaleMode=AutoScaleMode.None};
          host.SetBounds(left,top,width,height);
          IntPtr handle=host.Handle;
          Win.Check(SetLayeredWindowAttributes(handle,0,255,2),"Magnifier host alpha");
          control=CreateWindowEx(0,"Magnifier","InkDesk desktop",unchecked((int)0x50000000),0,0,width,height,handle,IntPtr.Zero,IntPtr.Zero,IntPtr.Zero);
          Win.Check(control!=IntPtr.Zero,"Create magnifier control");
          // Create the marshaling handle before releasing the worker.
          ready.Set();
        }catch(Exception e){failure=e;ready.Set();return;}
        try{Application.Run();}finally{if(host!=null)host.Dispose();}
      });
      thread.IsBackground=true;thread.SetApartmentState(ApartmentState.STA);thread.Start();ready.WaitOne();
    }
    if(failure!=null)throw new InvalidOperationException("Cannot create desktop magnifier",failure);
  }
  public void Apply(Visual view,Win.Rect source){
    host.Invoke((Action)delegate {
      List<IntPtr> excluded=new List<IntPtr>();excluded.Add(host.Handle);
      IntPtr ink=overlay;
      EnumWindows(delegate(IntPtr window,IntPtr unused){uint pid;GetWindowThreadProcessId(window,out pid);if(pid==(uint)owner){excluded.Add(window);if(ink==IntPtr.Zero)ink=window;}return true;},IntPtr.Zero);
      if(!filterUnsupported){
        if(MagSetWindowFilterList(control,0,excluded.Count,excluded.ToArray()))IsolationMode="magnifier-filter";
        else {
          int code=Marshal.GetLastWin32Error();
          if(code!=50)throw new InvalidOperationException("Exclude InkDesk windows failed (Windows error "+code+")");
          filterUnsupported=true;
        }
      }
      if(filterUnsupported){
        // Some Windows/driver combinations support the control transforms but
        // reject even an empty filter list with ERROR_NOT_SUPPORTED (50).
        // Electron must protect its own HWND: Windows forbids setting another
        // process's display affinity. Verify that protection, never assume it.
        uint affinity;
        Win.Check(GetWindowDisplayAffinity(overlay,out affinity),"Read InkDesk capture exclusion");
        if(affinity!=0x11)throw new InvalidOperationException("Windows filter lists are unavailable. Restart the updated InkDesk EXE to enable capture exclusion.");
        Win.Check(SetWindowDisplayAffinity(host.Handle,0x11),"Exclude magnifier host from capture");
        Win.Check(GetWindowDisplayAffinity(host.Handle,out affinity),"Read magnifier capture exclusion");
        if(affinity!=0x11)throw new InvalidOperationException("Windows did not apply magnifier capture exclusion");
        if(IsolationMode!="display-affinity"){
          int result=DwmFlush();if(result<0)Marshal.ThrowExceptionForHR(result);
          IsolationMode="display-affinity";
        }
      }
      Transform transform=new Transform {a=(float)view.scale,e=(float)view.scale,i=1};
      Win.Check(MagSetWindowTransform(control,ref transform),"MagSetWindowTransform");
      Win.Check(MagSetWindowSource(control,source),"MagSetWindowSource");
      currentSource=source;
      // InkDesk's always-on-top overlay stays above the click-through host.
      host.Show();
      Win.Check(SetWindowPos(host.Handle,ink==IntPtr.Zero?new IntPtr(-1):ink,left,top,width,height,0x10|0x40),"Place desktop magnifier");
      InvalidateRect(control,IntPtr.Zero,false);
    });
  }
  public void Refresh(){host.Invoke((Action)delegate{Win.Check(MagSetWindowSource(control,currentSource),"Refresh desktop source");InvalidateRect(control,IntPtr.Zero,false);});}
  public void Dispose(){if(host!=null&&!host.IsDisposed)host.Invoke((Action)delegate{host.Close();Application.ExitThread();});if(thread!=Thread.CurrentThread)thread.Join(2000);}
}
