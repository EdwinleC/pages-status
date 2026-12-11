"""Generate a Pages status snapshot using the Python standard library."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from html import escape
from pathlib import Path
from string import Template
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener
import json, os, re, time

ROOT=Path(__file__).resolve().parent
TITLES={"team-vexryn-site":"Team Vexryn","house-xyloo-viii":"House Xyloo VIII",
        "mouse_sens_calculator":"SENS/LAB","edwin-portfolio":"Edwin’s portfolio","pages-status":"Pages Status"}

DETAILS={
 "edwin-portfolio": ("Software engineering case studies, an interactive AI Lab and a contact form.","HTML · CSS · JavaScript"),
 "house-xyloo-viii": ("An NFC guest page with a house guide, playlist and photo gallery.","HTML · CSS · NFC"),
 "mouse_sens_calculator": ("A CS2 sensitivity lab with repeatable aim trials and input diagnostics.","Next.js · TypeScript · Three.js"),
 "team-vexryn-site": ("Team roster, match centre, ACGL standings and highlights.","HTML · CSS · JavaScript"),
 "pages-status": ("Discovers and checks the public Pages sites on this account.","Python · GitHub Actions"),
}

def metadata(repo, info):
    desc,stack=DETAILS.get(repo.casefold(),(info.get("description") or "A public GitHub Pages project.",""))
    if not isinstance(desc,str):
        desc="A public GitHub Pages project."
    try:
        pushed=datetime.fromisoformat(info.get("pushed_at","").replace("Z","+00:00"))
        date=pushed.astimezone(timezone(timedelta(hours=2))).strftime("%d %b %Y")
    except (AttributeError,ValueError,OverflowError):
        date=None
    return dict(description=desc[:180],stack=stack,code_updated=date,visits=None)

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None
OPEN=build_opener(NoRedirect())

def fetch(owner, page, token):
    headers={"Accept":"application/vnd.github+json","User-Agent":"PagesStatus/1.0"}
    if token:
        headers["Authorization"]="Bearer "+token
    with OPEN.open(Request(f"https://api.github.com/users/{owner}/repos?type=owner&per_page=100&page={page}",headers=headers),timeout=15) as r:
        return json.load(r)

def discover(owner, token="", get=fetch, records=None):
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9-]{0,38}",owner):
        raise ValueError("Invalid owner")
    names=set()
    for page in range(1,51):
        data=get(owner,page,token)
        if not isinstance(data,list):
            raise ValueError("Invalid repository list")
        for r in data:
            name=r.get("name","")
            if (r.get("private") is False and r.get("has_pages") is True and
                r.get("owner",{}).get("login","").casefold()==owner.casefold() and
                re.fullmatch(r"[A-Za-z0-9_.-]{1,100}",name) and name not in {".",".."}):
                names.add(name)
                if records is not None:
                    records[name]=r
        if len(data)<100:
            return sorted(names,key=lambda n:(n.casefold()=="pages-status",n.casefold()))
    raise ValueError("Repository listing exceeded limit")

def site_url(owner, repo):
    host=owner.lower()+".github.io"
    return f"https://{host}/"+("" if repo.casefold()==host else quote(repo,safe="")+"/")

def probe(url):
    start=time.monotonic()
    try:
        with OPEN.open(Request(url,headers={"User-Agent":"PagesStatus/1.0","Cache-Control":"no-cache"}),timeout=8) as r:
            return r.status,round((time.monotonic()-start)*1000)
    except HTTPError as e:
        with e:
            return e.code,None
    except (URLError,TimeoutError,OSError):
        return None,None

def check(owner, repo, get=probe, wait=time.sleep):
    url=site_url(owner,repo)
    for i in range(2):
        code,ms=get(url)
        if code is not None and 200<=code<300:
            state="up"
            break
        if code is not None and 300<=code<400:
            state="redirect"
            break
        state="unreachable"
        if i==0:
            wait(2)
    return dict(repo=repo,title=TITLES.get(repo.casefold(),repo),url=url,state=state,http=code,ms=ms,**metadata(repo,{}))

ANALYTICS_HOST="edwinlec-pages.goatcounter.com"
ANALYTICS_START="2026-12-11"
TRACKED={"edwin-portfolio","house-xyloo-viii","team-vexryn-site","Mouse_Sens_Calculator","pages-status"}

def counter_url(repo, today):
    path=quote("/"+repo,safe="")
    # The unbounded endpoint can omit visits recorded on the current day.
    dates=urlencode({"start":ANALYTICS_START,"end":(today+timedelta(days=1)).isoformat()})
    return f"https://{ANALYTICS_HOST}/counter/{path}.json?{dates}"

def read_visits(repo, open_url=OPEN.open, today=None):
    if repo not in TRACKED:
        return None
    url=counter_url(repo,today or datetime.now(timezone.utc).date())
    request=Request(url,headers={"Accept":"application/json","User-Agent":"PagesStatus/1.2"})
    try:
        with open_url(request,timeout=8) as response:
            data=json.loads(response.read(4096))
        value=data.get("count") if isinstance(data,dict) else None
        if isinstance(value,bool):
            return None
        if isinstance(value,(int,str)) and re.fullmatch(r"[0-9]{1,15}",re.sub(r"[\s,]","",str(value))):
            return int(re.sub(r"[\s,]","",str(value)))
    except (HTTPError,URLError,TimeoutError,OSError,ValueError) as error:
        if isinstance(error,HTTPError):
            error.close()
    return None

def render(owner, rows, now):
    iso=now.isoformat(timespec="seconds")
    local=now.astimezone(timezone(timedelta(hours=2))).strftime("%d %b %Y · %H:%M SAST")
    labels=dict(up="Reachable",redirect="Redirect",unreachable="Not reachable")
    cards=[]
    for r in rows:
        http=f'HTTP {r["http"]}' if r["http"] is not None else "No HTTP response"
        timing=f'{r["ms"]} ms' if r["ms"] is not None else "—"
        desc=escape(r.get("description",""))
        stack=escape(r.get("stack",""))
        source=f'https://github.com/{quote(owner,safe="")}/{quote(r["repo"],safe="")}'
        pushed=escape(r.get("code_updated") or "Unknown")
        visits=("Unavailable" if r["repo"] in TRACKED else "Not connected") if r.get("visits") is None else f'{int(r["visits"]):,}'
        visit_attrs=(f' data-counter-repo="{escape(r["repo"])}"' if r["repo"] in TRACKED else "")
        if r.get("visits") is not None:
            visit_attrs+=' title="Last published count"'
            visits+=' <small>· snapshot</small>'
        cards.append(f'<article class="card"><div class="row"><span class="pill {r["state"]}">{labels[r["state"]]}</span>'
                     f'<span class="mono">{escape(http)}</span></div><h2>{escape(r["title"])}</h2><div class="mono">{escape(r["repo"])}</div>'
                     f'<p class="description">{desc}</p><p class="stack">{stack}</p>'
                     f'<dl class="facts"><div><dt>Response time</dt><dd>{escape(timing)}</dd></div>'
                     f'<div><dt>Last repo push</dt><dd>{pushed}</dd></div><div><dt>Recorded visits</dt><dd{visit_attrs}>{visits}</dd></div></dl>'
                     f'<div class="row cardfoot"><a href="{escape(r["url"])}">Open site <span aria-hidden="true">↗</span></a>'
                     f'<a href="{escape(source)}">Source <span aria-hidden="true">↗</span></a></div></article>')
    up=sum(r["state"]=="up" for r in rows)
    html=Template((ROOT/"dashboard.html").read_text(encoding="utf-8")).substitute(
        owner=escape(owner),total=len(rows),up=up,other=len(rows)-up,iso=iso,local=local,
        analytics_start=ANALYTICS_START,analytics_host=ANALYTICS_HOST,
        cards="\n".join(cards) or "<p>No public Pages sites detected yet.</p>")
    return html,dict(owner=owner,checked_at=iso,sites=rows)

def main():
    owner=os.getenv("PAGES_OWNER","EdwinleC")
    records={}
    repos=discover(owner,os.getenv("GITHUB_TOKEN",""),records=records)
    with ThreadPoolExecutor(max_workers=6) as pool:
        rows=list(pool.map(lambda repo:check(owner,repo),repos))
    for row in rows:
        row.update(metadata(row["repo"],records[row["repo"]]))
    with ThreadPoolExecutor(max_workers=5) as pool:
        for row,count in zip(rows,pool.map(read_visits,(row["repo"] for row in rows))):
            row["visits"]=count
    page,data=render(owner,rows,datetime.now(timezone.utc))
    out=ROOT/"_site"
    out.mkdir(exist_ok=True)
    (out/"index.html").write_text(page,encoding="utf-8")
    (out/"status.json").write_text(json.dumps(data,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    print("Checked",len(rows),"public Pages sites.")

if __name__=="__main__":
    main()
