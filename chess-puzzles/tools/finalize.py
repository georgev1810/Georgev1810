"""raw_*.json + curated classics -> app/src/main/assets/puzzles.js
Second engine pass: difficulty estimate, alternative winning moves, themes, line verification."""
import chess,chess.engine,json,math,os,re,hashlib
from multiprocessing import Pool
H=os.path.dirname(os.path.abspath(__file__));D=H+'/data/';MATE=100000
# iconic moments, taken from the moves actually played: game, ply of first solver move, plies
CURATED=[("Kasparov's Immortal",49,3),("Kasparov's Immortal",71,5),("Rubinstein's Immortal",44,1),("Morphy's Queen Sacrifice",34,3),("Lasker's Double Bishop Sacrifice",29,7),
 ("The Game of the Century",22,1),("The Game of the Century",34,3),("Botvinnik's Combination",59,7),("Nezhmetdinov's Queen Sacrifice",48,3),("The Opera Game",19,3),("The Opera Game",25,1),
 ("Fischer's Match Masterpiece",77,1),("Greco's Queen Sacrifice",11,5),("Réti's Double Check",17,5),("The Shower of Gold",46,1),("Anand's Modern Immortal",46,1),("The King Walk",29,1)]
DROP=[("The Immortal Game",35),("Lasker's Double Bishop Sacrifice",30),("Kasparov's Immortal",72),("The Game of the Century",35),("Botvinnik's Combination",60),("Réti's Double Check",18),("Greco's Queen Sacrifice",12)]
STUDIES=[("The Saavedra Position","Fernando Saavedra","1895","8/8/1KP5/3r4/8/8/8/k7 w - - 0 1","c6c7 d5d6 b6b5 d6d5 b5b4 d5d4 b4b3 d4d3 b3c2 d3d4 c7c8r d4a4 c2b3"),
 ("Morphy’s Mate in Two","Paul Morphy","1840s","kbK5/pp6/1P6/8/8/8/8/R7 w - - 0 1","a1a6 b7a6 b6b7")]
V={'p':1,'n':3,'b':3,'r':5,'q':9,'k':0}
def win(cp): return 2/(1+math.exp(-0.00368208*max(-1500,min(1500,cp))))-1
E=None
def init():
    global E;E=chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish');E.configure({'Hash':32})
def sc(i): return i['score'].relative.score(mate_score=MATE)
def material(b,c): return sum(V[p.symbol().lower()]*(1 if p.color==c else -1) for p in b.piece_map().values())
def find_depth(b,m):
    """depth from which a fresh search settles on the move (cap 18)"""
    last=1
    with E.analysis(b,chess.engine.Limit(depth=18,nodes=600000),game=object()) as an:
        for i in an:
            if 'pv' in i and 'depth' in i and i['pv'][0]!=m: last=i['depth']+1
    return min(last,18)
def themes(b,line,mate):
    me=b.turn;t=[];b=b.copy();start=material(b,me);low=start;big=max(0,sum(V[p.symbol().lower()] for p in b.piece_map().values() if p.piece_type!=1))
    pieces=[p.piece_type for p in b.piece_map().values()]
    if mate:t.append(f'Mate in {mate}' if mate<4 else 'Mate in 4+')
    for k,u in enumerate(line):
        m=chess.Move.from_uci(u);mine=k%2==0;pc=b.piece_at(m.from_square).piece_type;ep=b.is_en_passant(m);cap=b.piece_at(m.to_square)
        quiet=mine and not b.is_capture(m) and not b.gives_check(m) and not m.promotion
        b.push(m)
        if not mine:
            low=min(low,material(b,me)); 
            if m.to_square==chess.Move.from_uci(line[k-1]).to_square and prevpc==chess.QUEEN and V.get(prevcap,0)<8: t.append('Queen sacrifice')
            continue
        prevpc=pc;prevcap=cap.symbol().lower() if cap else ''
        if quiet and k==0:t.append('Quiet move')
        if ep:t.append('En passant')
        if m.promotion:t.append('Promotion' if m.promotion==chess.QUEEN else 'Underpromotion')
        ch=b.checkers()
        if len(ch)>1:t.append('Double check')
        elif ch and m.to_square not in ch and not b.is_checkmate():t.append('Discovered check')
        if not b.is_game_over() and pc!=chess.KING:
            tg=[s for s in b.attacks(m.to_square) if (q:=b.piece_at(s)) and q.color!=me and (q.piece_type==chess.KING or V[q.symbol().lower()]>V[chess.piece_symbol(pc)] or (q.piece_type!=1 and not b.attackers(not me,s)))]
            if len(tg)>1 and not b.attackers(not me,m.to_square):t.append('Fork')
    if low<=start-2 and 'Queen sacrifice' not in t:t.append('Sacrifice')
    if b.is_checkmate():
        ks=b.king(not me);r=chess.square_rank(ks);last=b.peek();pc=b.piece_at(last.to_square).piece_type
        if pc==chess.KNIGHT and all((q:=b.piece_at(s)) and q.color!=me for s in chess.SquareSet(chess.BB_KING_ATTACKS[ks])):t.append('Smothered mate')
        if pc in(4,5) and r==(7 if me else 0) and chess.square_rank(last.to_square)==r and all((q:=b.piece_at(s)) and q.color!=me for s in chess.SquareSet(chess.BB_KING_ATTACKS[ks]) if chess.square_rank(s)!=r):t.append('Back-rank mate')
    if big<=26:t.append('Endgame')
    elif b.fullmove_number<=15:t.append('Opening')
    return list(dict.fromkeys(t))
def fin(j):
    s=j['src'];b=chess.Board(j['fen'])
    if j.get('pre'):b.push_uci(j['pre'])
    b0=b.copy();line=j['line'];alts=[];dep=[];bad=None;first=None
    for k,u in enumerate(line):
        m=chess.Move.from_uci(u)
        if m not in b.legal_moves: return dict(err=f"{s} illegal {u}")
        if k%2==0:
            r=E.analyse(b,chess.engine.Limit(nodes=700000),multipv=6,game=object());best=sc(r[0]);d={i['pv'][0].uci():sc(i) for i in r}
            if first is None:first=best
            v=d.get(u)
            if v is None or win(best)-win(v)>.3:bad=f"{s.get('name') or s['white']} {b.san(m)} is not best: {b.san(r[0]['pv'][0])} {best} vs {v}"
            alts.append([x for x,y in d.items() if x!=u and y>=250 and not(j.get('draw'))]);dep.append(find_depth(b,m))
        b.push(m)
    if bad and not j.get('trust'):return dict(err=bad)
    n=(len(line)+1)//2;mate=n if b.is_checkmate() else 0
    t=themes(b0,line,mate);legal=b0.legal_moves.count()
    r=560+(0 if mate==1 else 170)+(n-1)*(150 if mate else 190)+max(dep)*42+(130 if 'Quiet move' in t else 0)+(90 if {'Sacrifice','Queen sacrifice'}&set(t) and n>1 else 0)+(120 if 'Underpromotion' in t else 0)+min(legal,45)*3
    if b0.is_check():
        r-=120
        if n==1 and not mate and legal<=4:return dict(err=f"{s['white']}: only stepping out of check")
    r=int(round(min(2400,max(500,r))))
    o=dict(id=hashlib.md5((j['fen']+(j.get('pre') or '')).encode()).hexdigest()[:8],f=j['fen'],p=j.get('pre'),l=line,r=r,t=t,g='draw' if j.get('draw') else mate,w=s['white'],b=s['black'],e=s['event'],y=s['year'],s=s['result'])
    if any(alts):o['a']=alts
    o['_n']=s.get('name');o['_ply']=j.get('ply') or 0;o['_src']=j['kind'];o['_dep']=dep
    return o
def games():
    for l in open(H+'/famous_games.txt'):
        if l[0]=='@':h=[x.strip() for x in l[1:].split('|')]
        elif l[0]!='#' and l.strip():yield h,l.split()
def jobs():
    G={h[0]:(h,m) for h,m in games()}
    for k in('famous','positions','master','mates','studies'):
        for p in json.load(open(D+f'raw_{k}.json')) if os.path.exists(D+f'raw_{k}.json') else []:
            if 'failed' in p or p['src'].get('name')=='The Saavedra Position' or (p['src'].get('name'),p.get('ply')) in DROP:continue
            p['kind']=k;p['trust']='Shirov' in p['src'].get('name','');yield p
    for n,ply,c in CURATED:
        h,mv=G[n];b=chess.Board()
        for m in mv[:ply-2]:b.push_san(m)
        fen=b.fen();seq=[b.push_san(m).uci() for m in mv[ply-2:ply-1+c]]
        yield dict(kind='famous',ply=ply-1,trust=n in('The Shower of Gold',"Anand's Modern Immortal"),fen=fen,pre=seq[0],line=seq[1:],src=dict(name=n,white=h[1],black=h[2],event=h[3],year=h[4],result=h[5]))
    for n,by,y,fen,l in STUDIES:yield dict(kind='studies',fen=fen,pre=None,line=l.split(),src=dict(name=n,white=by,black='',event='Study' if 'Mate' not in n else 'Chess problem',year=y,result=''))
if __name__=='__main__':
    with Pool(int(os.environ.get('W','4')),init) as p:R=p.map(fin,list(jobs()),chunksize=2)
    for r in R:
        if 'err' in r:print('DROPPED',r['err'],flush=True)
    R=[r for r in R if 'err' not in r];u={}
    for r in R:u.setdefault(r['id'],r)
    json.dump(list(u.values()),open(D+'final.json','w'),ensure_ascii=False,indent=0);print(len(u),'verified')
    os._exit(0)
