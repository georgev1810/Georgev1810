"""Download recent titled-player games from Chess.com's public data API -> data/master_games.pgn"""
import json,urllib.request,concurrent.futures as cf,io,re,sys
import chess.pgn
API='https://api.chess.com/pub/player/'
P=['magnuscarlsen','hikaru','firouzja2003','fabianocaruana','danielnaroditsky','lachesisq','gukeshdommaraju','rpragchess','nihalsarin','gothamchess','wonderfultime','polish_fighter3000']
M=['2024/02','2023/10']
def get(u):
    r=urllib.request.Request(u,headers={'User-Agent':'chess-puzzle-builder/1.0'})
    try:return json.load(urllib.request.urlopen(r,timeout=30))
    except Exception as e:print(u,e,file=sys.stderr);return {}
names={}
def name(u):
    if u not in names:names[u]=(get(API+u).get('name')or u).strip()
    return names[u]
def one(a):
    p,m=a;out=[]
    for g in get(f'{API}{p}/games/{m}').get('games',[]):
        if g.get('rules')!='chess' or g['time_class'] not in('blitz','rapid') or 'pgn' not in g:continue
        w,b=g['white'],g['black']
        if min(w['rating'],b['rating'])<2700 or 'win' not in(w['result'],b['result']):continue
        if {w['result'],b['result']}&{'timeout','abandoned'}:continue
        n=len(re.findall(r'\d+\. ',g['pgn']))
        if 18<=n<=55:out.append((g,n))
    out.sort(key=lambda x:x[1]);return [g for g,_ in out[:14]]
if __name__=='__main__':
    with cf.ThreadPoolExecutor(4) as ex:R=list(ex.map(one,[(p,m) for p in P for m in M]))
    seen=set();k=0
    with open('data/master_games.pgn','w') as f:
        for g in sum(R,[]):
            if g['url'] in seen:continue
            seen.add(g['url']);x=chess.pgn.read_game(io.StringIO(g['pgn']));h=x.headers
            y=chess.pgn.Game();y.headers.update(White=name(g['white']['username'].lower()),Black=name(g['black']['username'].lower()),Date=h['Date'],Event=f"Chess.com {g['time_class']}",Site=g['url'],Result=h['Result'])
            n=y
            for m in x.mainline_moves():n=n.add_variation(m)
            print(y,file=f,end='\n\n');k+=1
    print(k,'games')
