using System;
using System.IO;
using System.IO.Pipes;
using System.Diagnostics;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Runtime.InteropServices;
using System.Threading;
using System.Web.Script.Serialization;
using System.Collections.Generic;
using System.Reflection;

[assembly: AssemblyTitle("InkDesk Native Magnification Helper")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]
[assembly: DefaultDllImportSearchPaths(DllImportSearchPath.System32)]

// Diagnostics: %APPDATA%\inkdesk\helper-debug.log (capped at 1 MB). Never throws.
static class HelperLog {
  static readonly object sync=new object();
  public static void Write(string message){
    try{lock(sync){
      string dir=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),"inkdesk");
      Directory.CreateDirectory(dir);
      string file=Path.Combine(dir,"helper-debug.log");
      try{if(new FileInfo(file).Exists&&new FileInfo(file).Length>1024*1024)File.Delete(file);}catch{}
      File.AppendAllText(file,DateTime.UtcNow.ToString("o")+" ["+Process.GetCurrentProcess().Id+"] "+message+Environment.NewLine);
    }}catch{}
  }
}

static class Win {
  [StructLayout(LayoutKind.Sequential)] public struct Rect { public int left, top, right, bottom; }
  [StructLayout(LayoutKind.Sequential)] public struct Point { public int x,y; }
  [StructLayout(LayoutKind.Sequential)] struct MonitorInfo { public int size; public Rect monitor,work; public uint flags; }
  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr window,uint flags);
  [DllImport("user32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern bool GetMonitorInfo(IntPtr monitor,ref MonitorInfo info);
  public static Rect MonitorBounds(IntPtr window){
    IntPtr monitor=MonitorFromWindow(window,2);
    Check(monitor!=IntPtr.Zero,"MonitorFromWindow");
    MonitorInfo info=new MonitorInfo {size=Marshal.SizeOf(typeof(MonitorInfo))};
    Check(GetMonitorInfo(monitor,ref info),"GetMonitorInfo");return info.monitor;
  }
  [DllImport("Magnification.dll",SetLastError=true)] [return:MarshalAs(UnmanagedType.Bool)] public static extern bool MagInitialize();
  [DllImport("Magnification.dll",SetLastError=true)] public static extern bool MagUninitialize();
  [DllImport("Magnification.dll",SetLastError=true)] public static extern bool MagGetFullscreenTransform(out float scale,out int x,out int y);
  [DllImport("Magnification.dll",SetLastError=true)] public static extern bool MagSetFullscreenTransform(float scale,int x,int y);
  [DllImport("Magnification.dll",SetLastError=true)] public static extern bool MagGetInputTransform(out bool enabled,out Rect source,out Rect destination);
  [DllImport("Magnification.dll",SetLastError=true)] public static extern bool MagSetInputTransform(bool enabled,ref Rect source,ref Rect destination);
  [DllImport("user32.dll")] public static extern int GetSystemMetrics(int index);
  [DllImport("user32.dll",SetLastError=true)] public static extern bool GetPhysicalCursorPos(out Point point);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr window,out uint process);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr window);
  [DllImport("advapi32.dll",SetLastError=true)] public static extern bool OpenProcessToken(IntPtr process,int access,out IntPtr token);
  [DllImport("advapi32.dll",SetLastError=true)] public static extern bool GetTokenInformation(IntPtr token,int kind,out int value,int size,out int returned);
  [DllImport("kernel32.dll")] public static extern bool CloseHandle(IntPtr handle);
  [DllImport("kernel32.dll",SetLastError=true)] public static extern bool GetNamedPipeClientProcessId(IntPtr pipe,out uint pid);
  [DllImport("advapi32.dll",CharSet=CharSet.Unicode,SetLastError=true)] public static extern bool ConvertStringSecurityDescriptorToSecurityDescriptor(string text,int revision,out IntPtr descriptor,out uint size);
  [DllImport("advapi32.dll",SetLastError=true)] public static extern bool GetSecurityDescriptorSacl(IntPtr descriptor,out bool present,out IntPtr sacl,out bool defaulted);
  [DllImport("advapi32.dll")] public static extern uint SetSecurityInfo(IntPtr handle,int type,uint info,IntPtr owner,IntPtr group,IntPtr dacl,IntPtr sacl);
  [DllImport("kernel32.dll")] public static extern IntPtr LocalFree(IntPtr memory);
  public static void Check(bool ok,string name) { if(!ok)throw new InvalidOperationException(name+" failed (Windows error "+Marshal.GetLastWin32Error()+")"); }
  public static bool UIAccess() {
    IntPtr token;Check(OpenProcessToken(Process.GetCurrentProcess().Handle,8,out token),"OpenProcessToken");
    try { int value,size;Check(GetTokenInformation(token,26,out value,4,out size),"TokenUIAccess");return value!=0; }
    finally { CloseHandle(token); }
  }
  public static Point Cursor(){Point point;Check(GetPhysicalCursorPos(out point),"GetPhysicalCursorPos");return point;}
  public static void AllowMediumClient(IntPtr pipe){
    IntPtr descriptor;uint size;Check(ConvertStringSecurityDescriptorToSecurityDescriptor("S:(ML;;NW;;;ME)",1,out descriptor,out size),"Pipe medium integrity descriptor");
    try{bool present,defaulted;IntPtr sacl;Check(GetSecurityDescriptorSacl(descriptor,out present,out sacl,out defaulted),"Pipe integrity label");uint result=SetSecurityInfo(pipe,6,0x10,IntPtr.Zero,IntPtr.Zero,IntPtr.Zero,sacl);if(result!=0)throw new InvalidOperationException("Cannot set pipe integrity label: "+result);}
    finally{LocalFree(descriptor);}
  }
}

sealed class Visual { public double scale; public int x,y; }
sealed class Input { public bool enabled; public Win.Rect source,destination; }
sealed class Snapshot {
  public Visual visual; public Input input;
  public static Snapshot Read() {
    float scale;int x,y;bool enabled;Win.Rect source,dest;
    Win.Check(Win.MagGetFullscreenTransform(out scale,out x,out y),"MagGetFullscreenTransform");
    Win.Check(Win.MagGetInputTransform(out enabled,out source,out dest),"MagGetInputTransform");
    return new Snapshot {visual=new Visual {scale=scale,x=x,y=y},input=new Input {enabled=enabled,source=source,destination=dest}};
  }
}

sealed class Session {
  readonly object sync=new object();
  Snapshot previous;
  DesktopMagnifier magnifier;
  readonly int ownerId;
  IntPtr overlayWindow;
  public Session(int owner=0){ownerId=owner;monitor=Win.MonitorBounds(IntPtr.Zero);width=monitor.right-monitor.left;height=monitor.bottom-monitor.top;}
  Visual view=new Visual {scale=1};
  string mode="NORMAL",error=null;
  DateTime alive=DateTime.UtcNow;
  IntPtr foreground;
  bool panning,gesturesEnabled,externalVisual;
  string mousePreviousMode;
  Win.Point panCursor;
  Visual panView;
  Win.Rect monitor;
  int width,height;
  readonly bool uiAccess=Win.UIAccess();
  public bool Expired { get { lock(sync)return (DateTime.UtcNow-alive).TotalSeconds>5; } }
  public object State(){return new {mode=mode,view=view,desktopBounds=monitor,error=error,backend="native-helper",isolationBackend=magnifier==null?null:magnifier.IsolationMode,panActive=panning,capabilities=new {available=uiAccess,uiAccess=uiAccess,architecture="x64",unscaledOverlay=true,multiMonitor=true,displayAffinityFallback=true,externalVisual=true,mouseGestures=true,mouseGestureModifiers="Win+Alt",defaultZoom=1,monitorCount=Win.GetSystemMetrics(80),reason=!uiAccess?"Helper does not have UIAccess":null}};}
  static bool SameRect(Win.Rect a,Win.Rect b){return a.left==b.left&&a.top==b.top&&a.right==b.right&&a.bottom==b.bottom;}
  Visual Clamp(double scale,double x,double y){
    if(Double.IsNaN(scale)||Double.IsInfinity(scale)||scale<1||scale>8)throw new ArgumentException("Zoom must be between 1 and 8");
    return new Visual {scale=scale,x=(int)Math.Round(Math.Max(monitor.left,Math.Min(monitor.right-width/scale,x))),y=(int)Math.Round(Math.Max(monitor.top,Math.Min(monitor.bottom-height/scale,y)))};
  }
  void Apply(Visual next){
    Win.Rect source=new Win.Rect {left=next.x,top=next.y,right=next.x+(int)Math.Round(width/next.scale),bottom=next.y+(int)Math.Round(height/next.scale)};
    Win.Rect dest=monitor;
    try {
      bool routeInput=mode=="LIVE_ZOOM_INTERACT";
      Win.Check(Win.MagSetInputTransform(routeInput,ref source,ref dest),"MagSetInputTransform");
      if(magnifier!=null)magnifier.Apply(next,source);
      Snapshot actual=Snapshot.Read();
      if(actual.visual.scale!=1||actual.visual.x!=0||actual.visual.y!=0||actual.input.enabled!=routeInput||(routeInput&&(!SameRect(actual.input.source,source)||!SameRect(actual.input.destination,dest))))throw new InvalidOperationException("Native transform read-back mismatch");
      view=next;
    } catch(Exception e) {error=e.Message;HelperLog.Write("Apply failed (thread "+Thread.CurrentThread.ManagedThreadId+"): "+e.Message);Restore();throw;}
  }
  void Zoom(double scale){
    Win.Point cursor=Win.Cursor();
    double x=Math.Max(0,Math.Min(width,cursor.x-monitor.left)),y=Math.Max(0,Math.Min(height,cursor.y-monitor.top));
    Apply(Clamp(scale,view.x+x/view.scale-x/scale,view.y+y/view.scale-y/scale));
  }
  void Enter(string next,double initialScale=1){
    if(next!="LIVE_ZOOM_INTERACT"&&next!="LIVE_ZOOM_DRAW"&&next!="LIVE_ZOOM_PAN")throw new ArgumentException("Invalid mode");
    if(!uiAccess)throw new InvalidOperationException("A trusted signed installation with UIAccess is required");
    if(previous==null){
      monitor=Win.MonitorBounds(overlayWindow);width=monitor.right-monitor.left;height=monitor.bottom-monitor.top;
      Snapshot original=Snapshot.Read();
      if(original.visual.scale!=1||original.input.enabled)throw new InvalidOperationException("Another desktop magnifier is active");
      foreground=Win.GetForegroundWindow();previous=original;view=new Visual {scale=1,x=monitor.left,y=monitor.top};
      try {mode=next;if(!externalVisual)magnifier=new DesktopMagnifier(ownerId,monitor,overlayWindow);Zoom(initialScale);}catch{Restore();throw;}
    }
    panning=false;mousePreviousMode=null;mode=next;Apply(view);
    if(next=="LIVE_ZOOM_INTERACT"&&!Win.SetForegroundWindow(foreground))error="Windows declined foreground restoration; use Alt+Tab to select the target app";
  }
  public void Restore(){lock(sync){
    panning=false;mousePreviousMode=null;
    Exception hostError=null;
    if(magnifier!=null){try{magnifier.Dispose();}catch(Exception e){hostError=e;}finally{magnifier=null;}}
    if(previous!=null){
      Exception visualError=null,inputError=null;
      try{Win.Check(Win.MagSetFullscreenTransform((float)previous.visual.scale,previous.visual.x,previous.visual.y),"Restore visual");}catch(Exception e){visualError=e;}
      try{Win.Rect source=previous.input.source,dest=previous.input.destination;Win.Check(Win.MagSetInputTransform(previous.input.enabled,ref source,ref dest),"Restore input");}catch(Exception e){inputError=e;}
      if(visualError!=null||inputError!=null){error="Restoration failed: "+(visualError==null?"":visualError.Message)+" "+(inputError==null?"":inputError.Message);throw new InvalidOperationException(error);}
      previous=null;
    }
    externalVisual=false;mode="NORMAL";view=new Visual {scale=1};
    if(hostError!=null)error="Magnifier host cleanup: "+hostError.Message;
  }}
  public object Command(Dictionary<string,object> request){lock(sync){
    alive=DateTime.UtcNow;
    string op=Convert.ToString(request["op"]);
    if(op=="state"||op=="ping")return State();
#if PROBE
    throw new InvalidOperationException("Read-only probe cannot change desktop or input state");
#else
    if(op=="gestures"){
      gesturesEnabled=Convert.ToBoolean(request["enabled"]);
      IntPtr candidate=new IntPtr(Int64.Parse(Convert.ToString(request["overlayWindow"])));
      uint owner;Win.GetWindowThreadProcessId(candidate,out owner);
      if(owner!=(uint)ownerId){gesturesEnabled=false;throw new InvalidOperationException("Gesture overlay owner mismatch");}
      overlayWindow=candidate;
      if(previous==null){monitor=Win.MonitorBounds(overlayWindow);width=monitor.right-monitor.left;height=monitor.bottom-monitor.top;}
      return State();
    }
    if(op=="enter"){
      if(previous==null){
        if(!request.ContainsKey("overlayWindow"))throw new ArgumentException("InkDesk overlay HWND is required");
        externalVisual=request.ContainsKey("externalVisual")&&Convert.ToBoolean(request["externalVisual"]);
        IntPtr candidate=new IntPtr(Int64.Parse(Convert.ToString(request["overlayWindow"])));
        uint pid;Win.GetWindowThreadProcessId(candidate,out pid);
        if(pid!=(uint)ownerId)throw new InvalidOperationException("Overlay window does not belong to InkDesk owner");
        overlayWindow=candidate;
      }
      Enter(Convert.ToString(request["mode"]),request.ContainsKey("initialScale")?Convert.ToDouble(request["initialScale"]):1);return State();
    }
    if(op=="exit"){Restore();return State();}
    if(previous==null)throw new InvalidOperationException("Live Zoom is not active");
    if(op=="zoom"){Zoom(Convert.ToDouble(request["scale"]));return State();}
    if(op=="pan-start"){
      if(mode!="LIVE_ZOOM_PAN")throw new InvalidOperationException("Pan mode must own input");
      panCursor=Win.Cursor();panView=view;panning=true;return State();
    }
    if(op=="pan-end"){panning=false;return State();}
    throw new ArgumentException("Unsupported helper command");
#endif
  }}
  public void ConfigureMouse(MouseGestures mouse){lock(sync){mouse.Configure(gesturesEnabled,true,monitor);}}
  public bool MousePanning {get{lock(sync)return mousePreviousMode!=null;}}
  public void MouseGesture(MouseGesture gesture){lock(sync){
    if(previous==null)return;
    if(gesture.action=="pan-start"&&mousePreviousMode==null){
      mousePreviousMode=mode;mode="LIVE_ZOOM_PAN";panCursor=new Win.Point {x=gesture.x,y=gesture.y};panView=view;panning=true;Apply(view);
    }else if(gesture.action=="pan-end"&&mousePreviousMode!=null){
      Apply(Clamp(view.scale,panView.x-(gesture.x-panCursor.x)/view.scale,panView.y-(gesture.y-panCursor.y)/view.scale));
      string restoreMode=mousePreviousMode;mousePreviousMode=null;panning=false;mode=restoreMode;Apply(view);
    }
  }}
  public void Tick(){lock(sync){
    if(previous==null)return;
    if(!SameRect(Win.MonitorBounds(overlayWindow),monitor)){HelperLog.Write("Tick: overlay monitor bounds changed; restoring");Restore();return;}
    if(magnifier!=null)magnifier.Refresh();
    if(panning){Win.Point point=Win.Cursor();Visual next=Clamp(view.scale,panView.x-(point.x-panCursor.x)/view.scale,panView.y-(point.y-panCursor.y)/view.scale);if(next.x!=view.x||next.y!=view.y)Apply(next);}
  }}
}

static class Program {
  static readonly JavaScriptSerializer Json=new JavaScriptSerializer {MaxJsonLength=8192};
  static string ReadLine(StreamReader reader){
    System.Text.StringBuilder value=new System.Text.StringBuilder();
    for(int i=0;i<8192;i++){int c=reader.Read();if(c<0)return value.Length==0?null:value.ToString();if(c=='\n')return value.ToString();if(c!='\r')value.Append((char)c);}
    throw new InvalidDataException("Helper request exceeds 8192 characters");
  }
  static string Arg(string[] args,string key){int i=Array.IndexOf(args,key);if(i<0||i+1>=args.Length)throw new ArgumentException("Missing "+key);return args[i+1];}
  static void VerifyOwner(Process owner){
    if(owner.SessionId!=Process.GetCurrentProcess().SessionId)throw new InvalidOperationException("Owner session mismatch");
    IntPtr token;Win.Check(Win.OpenProcessToken(owner.Handle,8,out token),"Owner token");
    try{using(WindowsIdentity identity=new WindowsIdentity(token)){if(!identity.User.Equals(WindowsIdentity.GetCurrent().User))throw new InvalidOperationException("Owner identity mismatch");}}
    finally{Win.CloseHandle(token);}
  }
  [STAThread] static int Main(string[] args){
    if(!Environment.Is64BitProcess)return 1;
#if !PROBE
    HelperLog.Write("start");
    AppDomain.CurrentDomain.UnhandledException+=delegate(object sender,UnhandledExceptionEventArgs e){HelperLog.Write("crash: unhandled exception: "+e.ExceptionObject);};
#endif
#if PROBE
    Win.Check(Win.MagInitialize(),"MagInitialize");
#endif
    // Release: only the worker thread calls MagInitialize. Windows serves the
    // Magnification API solely to the first thread that initialized it; every
    // other thread gets error 21 (verified), so main must not initialize first.
    Session session=new Session(Array.IndexOf(args,"--owner")>=0?Int32.Parse(Arg(args,"--owner")):0);
    MouseGestures mouse=null;
    try{
#if PROBE
      if(Array.IndexOf(args,"--probe")>=0){Console.WriteLine(Json.Serialize(new {uiAccess=Win.UIAccess(),snapshot=Snapshot.Read(),state=session.State()}));return 0;}
#endif
      string pipeName=Arg(args,"--pipe"),nonce=Arg(args,"--nonce");int ownerId=Int32.Parse(Arg(args,"--owner"));
      if(!System.Text.RegularExpressions.Regex.IsMatch(pipeName,"^InkDesk-[a-f0-9]{32}$")||!System.Text.RegularExpressions.Regex.IsMatch(nonce,"^[a-f0-9]{64}$"))throw new ArgumentException("Invalid pipe handshake");
      using(Process owner=Process.GetProcessById(ownerId)){
        VerifyOwner(owner);
        PipeSecurity security=new PipeSecurity();security.SetAccessRuleProtection(true,false);
        security.AddAccessRule(new PipeAccessRule(new SecurityIdentifier(WellKnownSidType.NetworkSid,null),PipeAccessRights.FullControl,AccessControlType.Deny));
        security.AddAccessRule(new PipeAccessRule(WindowsIdentity.GetCurrent().User,PipeAccessRights.FullControl,AccessControlType.Allow));
        using(NamedPipeServerStream pipe=new NamedPipeServerStream(pipeName,PipeDirection.InOut,1,PipeTransmissionMode.Byte,PipeOptions.Asynchronous,8192,8192,security,HandleInheritability.None,PipeAccessRights.ChangePermissions|PipeAccessRights.TakeOwnership)){
          Win.AllowMediumClient(pipe.SafePipeHandle.DangerousGetHandle());
          bool stop=false;StreamWriter eventWriter=null;object writeSync=new object();
          Action<object> publish=delegate(object value){lock(writeSync){if(eventWriter!=null)eventWriter.WriteLine(Json.Serialize(value));}};
          // Every Magnification API call (commands, ticks, mouse gestures, restore)
          // runs on this one worker thread, which owns its MagInitialize. Calls
          // from a thread-pool timer thread failed with Windows error 21 and the
          // helper then dropped Live Zoom to 100%.
          System.Collections.Concurrent.BlockingCollection<Action> work=new System.Collections.Concurrent.BlockingCollection<Action>();
          Action tick=delegate {
            if(stop)return;
            try{
              if(owner.HasExited||session.Expired){HelperLog.Write(owner.HasExited?"timer: owner process exited; stopping":"timer: no request for >5 s (heartbeat expired); stopping");session.Restore();stop=true;pipe.Dispose();return;}
              bool changed=false;
              if(mouse!=null){
                session.ConfigureMouse(mouse);MouseGesture gesture;
                for(int i=0;i<64&&mouse.TryRead(out gesture);i++){
                  if(gesture.action=="wheel")publish(new {eventType="mouse-wheel",delta=gesture.delta});
                  else {session.MouseGesture(gesture);changed=true;}
                }
              }
              session.Tick();
              if(changed||session.MousePanning)publish(new {eventType="state",state=session.State()});
            }catch(Exception e){HelperLog.Write("timer: exception, stopping: "+e);try{session.Restore();}catch(Exception r){HelperLog.Write("timer: restore failed: "+r.Message);}stop=true;pipe.Dispose();}
          };
          Thread worker=new Thread(delegate(){
            try{Win.Check(Win.MagInitialize(),"MagInitialize (worker)");}
            catch(Exception e){HelperLog.Write("worker: "+e.Message);stop=true;try{pipe.Dispose();}catch{}return;}
            try{
              while(!stop){
                DateTime due=DateTime.UtcNow.AddMilliseconds(16);Action item;
                while(!stop&&work.TryTake(out item,Math.Max(0,(int)(due-DateTime.UtcNow).TotalMilliseconds))){item();if(DateTime.UtcNow>=due)break;}
                tick();
              }
            }finally{
              try{session.Restore();}catch(Exception e){HelperLog.Write("worker: final restore failed: "+e.Message);}
              Win.MagUninitialize();
            }
          });
          worker.IsBackground=true;worker.Start();
          try{
            pipe.WaitForConnection();uint client;Win.Check(Win.GetNamedPipeClientProcessId(pipe.SafePipeHandle.DangerousGetHandle(),out client),"Pipe client PID");
            if(client!=(uint)ownerId)throw new InvalidOperationException("Pipe client is not the requested owner");
            using(StreamReader reader=new StreamReader(pipe,new System.Text.UTF8Encoding(false),false,8192,true))
            using(StreamWriter writer=new StreamWriter(pipe,new System.Text.UTF8Encoding(false),8192,true)){
              writer.AutoFlush=true;
              Dictionary<string,object> hello=Json.Deserialize<Dictionary<string,object>>(ReadLine(reader));
              if(!hello.ContainsKey("nonce")||Convert.ToString(hello["nonce"])!=nonce)throw new InvalidOperationException("Pipe authentication failed");
              lock(writeSync){writer.WriteLine(Json.Serialize(new {ready=true,protocol=1,state=session.State()}));eventWriter=writer;}
#if !PROBE
              mouse=new MouseGestures();
#endif
              while(!stop){
                string line=ReadLine(reader);if(line==null){HelperLog.Write("pipe: client closed the connection");break;}
                Dictionary<string,object> request=Json.Deserialize<Dictionary<string,object>>(line);object id=request.ContainsKey("id")?request["id"]:null;
                try{
                  object state=null;Exception failure=null;ManualResetEvent done=new ManualResetEvent(false);
                  work.Add(delegate(){try{state=session.Command(request);}catch(Exception e){failure=e;}finally{done.Set();}});
                  while(!done.WaitOne(100))if(stop||!worker.IsAlive)throw new InvalidOperationException("Helper worker stopped");
                  if(failure!=null)throw failure;
                  publish(new {id=id,ok=true,state=state});
                }
                catch(Exception e){HelperLog.Write("command "+Convert.ToString(request.ContainsKey("op")?request["op"]:"?")+" failed: "+e.Message);object failedState=null;try{failedState=session.State();}catch{}publish(new {id=id,ok=false,error=e.Message,state=failedState});}
              }
            }
          }finally{
            // The worker restores the desktop and uninitializes on its own thread.
            stop=true;
            if(!worker.Join(3000))HelperLog.Write("worker did not stop within 3 s");
          }
        }
      }
      HelperLog.Write("exit: normal");
      return 0;
    }catch(Exception e){
      HelperLog.Write("exit: exception: "+e);
#if PROBE
      Console.Error.WriteLine(e.Message);
#endif
      return 1;
    }finally{
      if(mouse!=null)try{mouse.Dispose();}catch{}
#if PROBE
      try{session.Restore();}finally{Win.MagUninitialize();}
#endif
    }
  }
}
