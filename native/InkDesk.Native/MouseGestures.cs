using System;
using System.Collections.Concurrent;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Threading;

sealed class MouseGesture {public string action;public int x,y,delta;}
// The low-level hook only queues gestures; desktop transforms and IPC never run
// inside its callback. Ordinary wheel/buttons pass through unchanged.
sealed class MouseGestures : IDisposable {
  sealed class Scope {public bool enabled,pan;public Win.Rect bounds;}
  [StructLayout(LayoutKind.Sequential)] struct MouseData {public Win.Point point;public uint data,flags,time;public UIntPtr extra;}
  [StructLayout(LayoutKind.Sequential)] struct Message {public IntPtr window;public uint message;public UIntPtr wparam;public IntPtr lparam;public uint time;public Win.Point point;public uint reserved;}
  delegate IntPtr Hook(int code,IntPtr message,IntPtr data);
  [DllImport("user32.dll",SetLastError=true)] static extern IntPtr SetWindowsHookEx(int kind,Hook callback,IntPtr module,uint thread);
  [DllImport("user32.dll")] static extern bool UnhookWindowsHookEx(IntPtr hook);
  [DllImport("user32.dll")] static extern IntPtr CallNextHookEx(IntPtr hook,int code,IntPtr message,IntPtr data);
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
  [DllImport("user32.dll")] static extern int GetMessage(out Message message,IntPtr window,uint min,uint max);
  [DllImport("user32.dll")] static extern bool PeekMessage(out Message message,IntPtr window,uint min,uint max,uint remove);
  [DllImport("user32.dll")] static extern bool PostThreadMessage(uint thread,uint message,UIntPtr wparam,IntPtr lparam);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("kernel32.dll",CharSet=CharSet.Unicode)] static extern IntPtr GetModuleHandle(string name);
  readonly ConcurrentQueue<MouseGesture> queue=new ConcurrentQueue<MouseGesture>();
  readonly Thread thread;
  readonly Hook callback;
  volatile Scope scope=new Scope();
  uint threadId,blocked;
  bool dragging,moving;
  Exception failure;
  public void Configure(bool enabled,bool pan,Win.Rect bounds){scope=new Scope {enabled=enabled,pan=pan,bounds=bounds};}
  public bool TryRead(out MouseGesture gesture){return queue.TryDequeue(out gesture);}
  static bool Down(int key){return (GetAsyncKeyState(key)&0x8000)!=0;}
  void Emit(string action,MouseData data,int delta=0){queue.Enqueue(new MouseGesture {action=action,x=data.point.x,y=data.point.y,delta=delta});}
  IntPtr Handle(int code,IntPtr message,IntPtr pointer){
    if(code<0)return CallNextHookEx(IntPtr.Zero,code,message,pointer);
    try{
      int kind=message.ToInt32();MouseData data=(MouseData)Marshal.PtrToStructure(pointer,typeof(MouseData));Scope current=scope;
      bool inside=data.point.x>=current.bounds.left&&data.point.x<current.bounds.right&&data.point.y>=current.bounds.top&&data.point.y<current.bounds.bottom;
      bool modifiers=(Down(0x5B)||Down(0x5C))&&Down(0x12)&&!Down(0x11)&&!Down(0x10);
      if(kind==0x208&&dragging){dragging=false;if(moving)Emit("pan-end",data);moving=false;return new IntPtr(1);}
      // The middle-up can be lost (secure desktop, Win+L, hook timeout). Without
      // this, every click and wheel would stay swallowed system-wide.
      if(dragging&&!Down(0x04)){dragging=false;if(moving)Emit("pan-end",data);moving=false;}
      if(dragging&&moving&&(!current.enabled||!current.pan||!modifiers)){
        // End movement when the chord is released; keep owning the eventual
        // middle-button up so apps never receive half of this gesture.
        Emit("pan-end",data);moving=false;
      }
      if(kind==0x200&&dragging)return CallNextHookEx(IntPtr.Zero,code,message,pointer);
      if(kind==0x207&&current.enabled&&current.pan&&inside&&modifiers){dragging=true;moving=true;Emit("pan-start",data);return new IntPtr(1);}
      uint button=kind==0x201||kind==0x202?1u:kind==0x204||kind==0x205?2u:kind==0x20B||kind==0x20C?((data.data>>16)==1?4u:8u):0u;
      bool down=kind==0x201||kind==0x204||kind==0x20B;
      if(button!=0&&down&&(dragging||(blocked&button)!=0)){blocked|=button;return new IntPtr(1);}
      if(button!=0&&!down&&(blocked&button)!=0){blocked&=~button;return new IntPtr(1);}
      if(dragging&&(kind==0x20A||kind==0x20E))return new IntPtr(1);
      if(kind==0x20A&&current.enabled&&inside&&modifiers){int delta=unchecked((short)(data.data>>16));if(delta!=0){Emit("wheel",data,delta);return new IntPtr(1);}}
    }catch{ /* Never unwind through a Windows hook callback. */ }
    return CallNextHookEx(IntPtr.Zero,code,message,pointer);
  }
  public MouseGestures(){
    callback=Handle;
    using(ManualResetEvent ready=new ManualResetEvent(false)){
      thread=new Thread(delegate(){
        Message message;PeekMessage(out message,IntPtr.Zero,0,0,0);threadId=GetCurrentThreadId();
        IntPtr hook=SetWindowsHookEx(14,callback,GetModuleHandle(null),0);
        if(hook==IntPtr.Zero){failure=new Win32Exception(Marshal.GetLastWin32Error());ready.Set();return;}
        ready.Set();try{while(GetMessage(out message,IntPtr.Zero,0,0)>0){}}finally{UnhookWindowsHookEx(hook);}
      });
      thread.IsBackground=true;thread.Start();ready.WaitOne();
    }
    if(failure!=null)throw new InvalidOperationException("Cannot register zoom mouse gestures",failure);
  }
  public void Dispose(){Configure(false,false,new Win.Rect());if(threadId!=0)PostThreadMessage(threadId,0x12,UIntPtr.Zero,IntPtr.Zero);if(thread!=Thread.CurrentThread)thread.Join(2000);}
}
