import json,sys,http.server,urllib.parse,time,datetime,base64,zlib,struct,threading
ME="8379a057-2419-4163-96f9-0612ef13ea32";P={"Alex_Local":"26a4fcde-de39-4ff0-8ea1-786582b7d8ee","BauMeister":"069a79f4-44e9-4726-a5be-fca90e38aaf5","RedstoneRita":"853c80ef-3c37-49fd-aa49-938b674adae6","NachtWolf":"61699b2e-d327-4a01-9f1e-0ea8c3f06bc6"}
N={v:k for k,v in P.items()};N[ME]="ReviewTester"
now=lambda:int(time.time()*1000);today=datetime.date.today().isoformat()
S={"due":None,"blocked":[],"votes":{},"msgs":{},"comments":{},"code":sys.argv[2] if len(sys.argv)>2 else "test-code"}
def user(u): return {"uuid":u,"ign":N[u],"lastSeen":"2026-12-26T10:00:00","rank":"DEFAULT","noRiskPlusExpirationDate":now()+10**9 if u==P["BauMeister"] else None,"loginStreak":{"days":5,"maxDays":12,"lastDay":today}}
def png(a,b,w=640,h=360):
    rows=b"".join(b"\0"+b"".join(bytes(int(a[c]+(b[c]-a[c])*(y/h)) - (18 if ((x//40+y//40)%2) else 0) for c in range(3)) for x in range(w)) for y in range(h))
    c=lambda t,d:struct.pack(">I",len(d))+t+d+struct.pack(">I",zlib.crc32(t+d))
    return b"\x89PNG\r\n\x1a\n"+c(b"IHDR",struct.pack(">IIBBBBB",w,h,8,2,0,0,0))+c(b"IDAT",zlib.compress(rows))+c(b"IEND",b"")
IMG=[png((90,150,220),(60,120,60)),png((230,150,80),(90,50,60)),png((60,60,110),(30,40,60)),png((120,190,200),(150,130,90))]
ids=[f"{i:024x}" for i in range(1,9)];AU=[ME]+list(P.values())
def post(i):
    a=AU[i]; v=S["votes"].get(ids[i])
    return {"post":{"_id":ids[i],"author":a,"uploadDate":today,"uploadTime":"14:0%d:00"%i,"mcRealDate":today,"mcRealTime":"14:00:00","region":"EUROPE","title":["Mein Turm","Neues Haus am See","Endlich fertig!","Redstone-Labor","Nachts im Wald"][i],"serverIp":"hglabor.de","friendsOnly":False,"mediaTypes":{},"status":"ACTIVE","comments":["c1","c2"]},"likes":12+i+(v is True),"dislikes":i+(v is False),"userRating":None if v is None else {"isPositive":v}}
def comments(p):
    return S["comments"].setdefault(p,[{"comment":{"_id":f"{0xa0+i:024x}","postId":p,"author":a,"text":t,"time":"14:1%d:00"%i},"replies":0,"likes":i,"dislikes":0} for i,(a,t) in enumerate([(P["Alex_Local"],"Sieht richtig gut aus!"),(P["NachtWolf"],"Wo ist das?")])])
def msgs(c):
    f=next((p for p in P.values() if p.replace("-","")[:24]==c),"")
    return S["msgs"].setdefault(c,[{"id":f"{c}-{i}","chatId":c,"senderId":s,"content":t,"createdAt":now()-600000+i*60000,"reactions":[]} for i,(s,t) in enumerate([(f,"Hey, kommst du heute online?"),(ME,"Ja, gegen acht."),(f,"Super, dann bauen wir weiter")])])
def chat(f):
    c=f.replace("-","")[:24]; m=msgs(c)[-1]; return {"id":c,"type":"PRIVATE","members":[ME,f],"unread":S.get("unread",{}).get(c,1 if f==P["Alex_Local"] else 0),"lastMessage":{"senderId":m["senderId"],"content":m["content"],"createdAt":m["createdAt"]}}
seen=set()
class H(http.server.BaseHTTPRequestHandler):
    protocol_version="HTTP/1.1"
    def log_message(s,*a): pass
    def out(s,o,c=200,ct="application/json",h={}):
        b=o if isinstance(o,bytes) else json.dumps(o).encode(); s.send_response(c); s.send_header("content-type",ct); s.send_header("content-length",str(len(b)))
        for k,v in h.items(): s.send_header(k,v)
        s.end_headers(); s.wfile.write(b)
    def go(s):
        u=urllib.parse.urlparse(s.path); p=u.path.replace("/api/v1/","/",1); q=dict(urllib.parse.parse_qsl(u.query)); m=s.command
        n=int(s.headers.get("content-length") or 0); raw=s.rfile.read(n); body=json.loads(raw) if raw[:1] in b'{["tf' and raw else None
        r=s.route(m,p,q,body); "/ctl/" in p or print(m,p,"->",r[1] if isinstance(r,tuple) and len(r)>1 else 200,flush=True)
        s.out(*r) if isinstance(r,tuple) else s.out(r)
    def route(s,m,p,q,b):
        x=p.strip("/").split("/")
        if p=="/launcher/auth/review":
            if b["code"]!=S["code"]: return {"error":"no"},401
            e=lambda d:base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip("=")
            return {"value":e({"alg":"HS256","typ":"JWT"})+"."+e({"uuid":ME,"username":"ReviewTester","iss":"NRC-Core-API","iat":int(time.time()),"exp":int(time.time())+86400})+".c2ln","uuid":ME,"username":"ReviewTester"}
        if p=="/core/user/deletion":
            if m=="POST": S["due"]=S["due"] or now()+14*86400000
            if m=="DELETE": S["due"]=None
            return {"dueAt":S["due"]}
        if x[:3]==["core","user","info"]: return user(x[3])
        if p=="/core/users/online": return [user(i) for i in b if i in N]
        if p=="/core/user": return user(ME)
        if p=="/payback/flags": return {"flags":{"chat.v2":{"enabled":True,"value":None}}}
        if p=="/payback/legal/updates": return json.load(open(__import__("os").path.join(__import__("os").path.dirname(__import__("os").path.abspath(__file__)),"legal.json")))
        if p=="/friends/user": return {"_id":ME,"state":S.get("state","ONLINE"),"lastActiveState":"ONLINE","server":None,"privacy":{}}
        if p=="/friends/status": S["state"]=b; return b
        if x[0]=="friends" and len(x)==2: return {"friends":[{"noriskUser":user(f),"otherUser":{"uuid":f},"onlineState":o,"server":sv} for f,o,sv in [(P["Alex_Local"],"ONLINE","hglabor.de"),(P["BauMeister"],"AFK",None),(P["RedstoneRita"],"OFFLINE",None)]],"pending":[] if S.get("acc") else [{"friendRequest":{"_id":"r1","sender":P["NachtWolf"],"receiver":ME,"currentState":"PENDING","timestamp":now()},"users":[user(P["NachtWolf"]),user(ME)]}]}
        if x[0]=="friends" and x[-1] in("add","remove"): S["acc"]=1; return {}
        if p=="/chat/presence": return {"friends":[]}
        if p=="/chat/blocks": return {"blocked":[{"userId":i,"name":N[i]} for i in S["blocked"]]}
        if x[:2]==["chat","blocks"]:
            (S["blocked"].append if m=="PUT" else S["blocked"].remove)(x[2]); return {}
        if p=="/chat/chats/private": return chat(b["friend"])
        if p=="/chat/chats": return {"chats":[chat(P["Alex_Local"]),chat(P["BauMeister"])]}
        if x[:2]==["chat","chats"] and x[-1]=="messages":
            if m=="POST":
                k={"id":f"m{now()}","chatId":x[2],"senderId":ME,"content":b.get("content",""),"createdAt":now(),"reactions":[],"nonce":b.get("nonce")}; msgs(x[2]).append(k); return k
            return {"messages":msgs(x[2])[::-1],"next":None,"syncedAt":now()}
        if x[:2]==["chat","chats"] and x[-1]=="read": S.setdefault("unread",{})[x[2]]=0; return {}
        if x[-1]=="report": return {}
        if p=="/mcreal/user": return {"user":{"region":"EUROPE","streak":{"days":4,"lastDay":today}},"postsWithRating":[post(0)],"punishment":None}
        if x[:3]==["mcreal","user","profile"]: return {"pinnedPosts":[None]*3,"lastPosts":[post(AU.index(x[3]))] if x[3] in AU else [],"firstJoinTimeStamp":1700000000000,"playTime":360000000,"loginStreak":{"days":5,"lastDay":today}}
        if p=="/mcreal/posts": return [post(i) for i in range(1,5)] if q.get("page","0")=="0" else []
        if x[:2]==["mcreal","post"] and x[-1]=="image": return IMG[(ids.index(x[2])+(q["type"]=="secondary"))%4],200,"image/png",{"content-disposition":"inline; filename=a.png"}
        if p=="/mcreal/post/rate": S["votes"][q.get("postId",x[2])]=q["isPositive"]=="true" if "isPositive" in q else None; return {}
        if p=="/mcreal/comments":
            if m=="POST":
                k={"comment":{"_id":f"{now():024x}","postId":q["postId"],"author":ME,"text":q.get("text") or q.get("comment","") ,"time":"15:00:00"},"replies":0,"likes":0,"dislikes":0}; comments(q["postId"]).insert(0,k); return k
            if m=="DELETE": return {}
            c=comments(q["postId"]); return {"singleTotalComments":len(c),"totalComments":len(c),"comments":c if q.get("page","0")=="0" else []}
        if p=="/mcreal/comments/rating": return {}
        if x[0]=="analytics": return {}
        if p=="/core/notifications": return []
        return {"error":"stub"},404
    do_GET=do_POST=do_PUT=do_DELETE=do_PATCH=go
