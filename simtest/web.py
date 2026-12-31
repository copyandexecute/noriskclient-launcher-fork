"""python3 web.py tap NAME | wait NAME | js CODE : finds a button of the app through the WebView debugger and taps it with a real touch.
Needs: pip install websocket-client, a debug build and one Android device in adb."""
import json, re, subprocess, sys, time, urllib.request, websocket
sh = lambda *a: subprocess.run(["adb", *a], capture_output=True, text=True).stdout
def js(code):
    s = re.findall(r"@(webview_devtools_remote_\d+)", sh("shell", "cat /proc/net/unix"))
    sh("forward", "tcp:9333", "localabstract:" + s[-1])
    page = [p for p in json.load(urllib.request.urlopen("http://127.0.0.1:9333/json")) if p["type"] == "page"][0]
    ws = websocket.create_connection(page["webSocketDebuggerUrl"], suppress_origin=True, timeout=20)
    ws.send(json.dumps({"id": 1, "method": "Runtime.evaluate", "params": {"expression": code, "returnByValue": True}}))
    while True:
        r = json.loads(ws.recv())
        if r.get("id") == 1: ws.close(); return r["result"]["result"].get("value")
FIND = """(()=>{const w=%s;const e=[...document.querySelectorAll('button,[role=button],a')].filter(b=>b.getClientRects().length)
.find(b=>((b.getAttribute('aria-label')||'')+' '+b.innerText).trim().toLowerCase().includes(w));if(!e)return null;
const r=e.getBoundingClientRect(),d=devicePixelRatio;return [Math.round((r.x+r.width/2)*d),Math.round((r.y+r.height/2)*d)]})()"""
what, arg = sys.argv[1:3]
if what == "js": print(js(arg)); sys.exit()
for _ in range(20):
    try: at = js(FIND % json.dumps(arg.lower()))
    except Exception as e: at = None; print("web:", e)
    if at: break
    time.sleep(1)
print(what, arg, at)
if at and what == "tap": sh("shell", "input", "tap", str(at[0]), str(at[1]))
sys.exit(0 if at else 1)
