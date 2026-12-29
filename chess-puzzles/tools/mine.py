"""Mine and verify puzzles with Stockfish.
usage: mine.py famous|positions|master|studies   -> data/raw_<src>.json
A puzzle is kept only while the solver has exactly ONE winning move at each turn."""
import chess,chess.pgn,chess.engine,json,math,sys,re,os
from multiprocessing import Pool
SRC=sys.argv[1] if len(sys.argv)>1 else ''; HERE=os.path.dirname(os.path.abspath(__file__)); D=HERE+'/data/'
PGN133=os.environ.get('POSITIONS_PGN','')
MATE=100000
E=None
def init():
    global E; E=chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish'); E.configure({'Threads':1,'Hash':64})
def sc(i,c): return i['score'].pov(c).score(mate_score=MATE)
def win(cp): return 2/(1+math.exp(-0.00368208*max(-1500,min(1500,cp))))-1
def top(b,n): return E.analyse(b,chess.engine.Limit(nodes=n),multipv=2)
def unique(b,n,draw=False):
    """(move,score) if there is a single good move, else None"""
    r=top(b,n); a=sc(r[0],b.turn)
    if len(r)==1: return (r[0]['pv'][0],a) if (a>250 or draw) else None
    z=sc(r[1],b.turn)
    if draw: ok=a>-60 and z<-300
    elif a>MATE-50: ok= z<MATE-50 and (z<900 or MATE-a<=3)
    else: ok= a>250 and win(a)-win(z)>0.45
    return (r[0]['pv'][0],a) if ok else None
def difficulty_depth(b,m):
    """search depth from which the engine sticks with the right move"""
    last=1
    with E.analysis(b,chess.engine.Limit(depth=16,nodes=400000)) as an:
        for i in an:
            if 'pv' in i and 'depth' in i and i['pv'][0]!=m: last=i['depth']+1
    return last
def solve(b,n,draw=False,maxlen=7):
    """line of uci starting with solver's move"""
    b=b.copy();line=[];first=None;me=b.turn
    while len(line)<maxlen*2:
        u=unique(b,n,draw)
        if not u: break
        if first is None: first=u[1]
        b.push(u[0]);line.append(u[0].uci())
        if b.is_game_over() : break
        r=E.analyse(b,chess.engine.Limit(nodes=n))
        b.push(r['pv'][0]);line.append(r['pv'][0].uci())
    if line and len(line)%2==0: line.pop()
    return line,first
def pack(b0,line,cp,**k):
    """b0: board with the opponent's move already on its stack (or none)"""
    p=dict(k); prev=b0.copy()
    if b0.move_stack: last=prev.pop(); p.update(fen=prev.fen(),pre=last.uci())
    else: p.update(fen=b0.fen(),pre=None)
    p.update(line=line,cp=cp,depth=difficulty_depth(b0,chess.Move.from_uci(line[0])))
    return p
def scan(job):
    """scan one full game"""
    meta,moves,strict=job; b=chess.Board();out=[];prev=None;busy=-1
    for i,m in enumerate(moves+[None]):
        if i>=9 and i>busy and not b.is_game_over():
            u=unique(b,12000)
            if u:
                # strict: the opponent has just gone wrong; the win was not already there
                before=-sc(E.analyse(prev,chess.engine.Limit(nodes=60000)),prev.turn) if prev is not None else 0
                last=b.peek(); recapture=last.to_square==u[0].to_square
                if (not strict or before<250) and not recapture:
                    line,cp=solve(b,900000)
                    minlen=1 if (cp and cp>=max(350,before+250)) or not strict else 3
                    if len(line)>=minlen: out.append(pack(b,line,cp,ply=i,src=meta)); busy=i+len(line)
        if m is None: break
        prev=b.copy(); b.push(chess.Move.from_uci(m))
    return out
def single(job):
    meta,fen,draw,n,pre=job; b=chess.Board(fen)
    if pre:b.push_uci(pre)
    line,cp=solve(b,n,draw)
    return [pack(b,line,cp,src=meta,draw=draw)] if line else [dict(failed=meta)]
def jobs():
    if SRC=='famous':
        for l in open(HERE+'/famous_games.txt'):
            l=l.strip()
            if l.startswith('@'):
                n,w,k,e,y,r=[x.strip() for x in l[1:].split('|')]
            elif l and l[0]!='#':
                b=chess.Board();mv=[b.push_san(x).uci() for x in l.split()]
                yield dict(name=n,white=w,black=k,event=e,year=y,result=r),mv,False
    elif SRC=='master':
        f=open(D+'master_games.pgn')
        while g:=chess.pgn.read_game(f):
            h=g.headers
            yield dict(white=h['White'],black=h['Black'],event=h['Event'],year=h['Date'][:4],result=h['Result'],url=h['Site']),[m.uci() for m in g.mainline_moves()],True
    elif SRC=='positions':
        f=open(PGN133)
        while g:=chess.pgn.read_game(f):
            h=g.headers
            if 'FEN' in h: yield dict(white=h['White'],black=h['Black'],event=h['Event'],year=h['Date'][:4],result=h['Result']),h['FEN'],False,900000,None
    else:
        for n,by,y,fen,draw in [
         ('Réti’s King Maneuver','Richard Réti','1921','7K/8/k1P5/7p/8/8/8/8 w - - 0 1',True),
         ('The Pawn Breakthrough','Classic endgame','','8/ppp5/8/PPP5/6k1/8/8/6K1 w - - 0 1',False),
         ('Shirov’s Impossible Bishop','Topalov vs Shirov','1998','8/8/4kpp1/3p1b2/p6P/2B5/6P1/6K1 b - - 0 47',False),
         ]:
            yield dict(name=n,white=by,black='',event='Study',year=y,result=''),fen,draw,12000000,None
if __name__=='__main__':
    J=list(jobs());out=[]
    with Pool(int(os.environ.get('W','4')),init) as p:
        for r in p.imap_unordered(single if SRC in('positions','studies') else scan,J):
            out+=r; json.dump(out,open(D+f'raw_{SRC}.json','w'),ensure_ascii=False)
    print(SRC,len(out),'failed',[o['failed'].get('name',o['failed']['white']) for o in out if 'failed' in o][:60])
    os._exit(0)
