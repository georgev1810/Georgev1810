"""Titled-player games from Chess.com's public API that ended in checkmate -> data/mates.json, then mine
their last moves for forced mates in 1-4 -> data/raw_mates.json"""
import json,io,os,random,concurrent.futures as cf
from multiprocessing import Pool
import chess,chess.pgn,chess.engine
import fetch_games as F
import mine
D=mine.D
P=F.P+['penguingm1','sam_copeland','chessbrah','imrosen','annacramling','alexandrabotez','gmbenjaminfinegold','grandmastergauri','vladislavartemiev','anishgiri']
def one(a):
    out=[]
    for g in F.get(f'{F.API}{a[0]}/games/{a[1]}').get('games',[]):
        if g.get('rules')=='chess' and 'pgn' in g and 'checkmated' in(g['white']['result'],g['black']['result']) and min(g['white']['rating'],g['black']['rating'])>1900:out.append(g)
    return out[:9]
def forced(b,n):
    """mate in n where only one first move (and one at each later turn) mates that fast"""
    b=b.copy();line=[]
    while n>1:
        r=mine.E.analyse(b,chess.engine.Limit(nodes=150000),multipv=2)
        if mine.sc(r[0],b.turn)!=mine.MATE-n or (len(r)>1 and mine.sc(r[1],b.turn)>=mine.MATE-n):return None
        for m in(r[0]['pv'][0],None):
            if m is None:m=mine.E.analyse(b,chess.engine.Limit(nodes=80000))['pv'][0]
            b.push(m);line.append(m.uci())
        n-=1
    k=[m for m in b.legal_moves if b.gives_check(m) and (b.push(m) or b.is_checkmate(),b.pop())[0]]
    return line+[k[0].uci()] if k else None
def scan(g):
    x=chess.pgn.read_game(io.StringIO(g['pgn']));mv=list(x.mainline_moves());L=len(mv)
    src=dict(white=g['wn'],black=g['bn'],event='Chess.com '+g['time_class'],year=x.headers['Date'][:4],result=x.headers['Result'],url=g['url'])
    for n in(4,3,2,1):          # keep the longest forced mate the winner actually had
        i=L-(2*n-1)
        if i<8:continue
        b=x.board()
        for m in mv[:i]:b.push(m)
        if n==1:
            k=[m for m in b.legal_moves if b.gives_check(m) and (b.push(m) or b.is_checkmate(),b.pop())[0]]
            if len(k)!=1:return []
            line=[k[0].uci()]
        else:
            line=forced(b,n)
            if not line:continue
        return [mine.pack(b,line,mine.MATE-n,ply=i,src=src)]
    return []
if __name__=='__main__':
    with cf.ThreadPoolExecutor(4) as ex:R=sum(ex.map(one,[(p,m) for p in P for m in('2024/03','2023/08')]),[])
    R=list({g['url']:g for g in R}.values())
    us={g[c]['username'].lower() for g in R for c in('white','black')}
    with cf.ThreadPoolExecutor(4) as ex:list(ex.map(F.name,us))
    for g in R:g['wn'],g['bn']=F.name(g['white']['username'].lower()),F.name(g['black']['username'].lower())
    print(len(R),'games ending in mate',flush=True)
    with Pool(3,mine.init) as p:o=sum(p.map(scan,R,chunksize=4),[])
    # keep every longer mate, but only a varied handful of mates in one
    ones=[q for q in o if len(q['line'])==1];o=[q for q in o if len(q['line'])>1];random.seed(7);random.shuffle(ones);by={}
    for q in ones:
        b=chess.Board(q['fen']);b.push_uci(q['pre']);by.setdefault(b.piece_type_at(chess.Move.from_uci(q['line'][0]).from_square),[]).append(q)
    for v in by.values():o+=v[:9]
    json.dump(o,open(D+'raw_mates.json','w'),ensure_ascii=False)
    import collections;print(len(o),collections.Counter((len(q['line'])+1)//2 for q in o));os._exit(0)
