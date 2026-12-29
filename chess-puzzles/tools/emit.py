"""data/final.json -> app/src/main/assets/puzzles.js (tiers, famous-game grouping, story blurbs)"""
import json,os,re,collections
H=os.path.dirname(os.path.abspath(__file__))
EASY,HARD=1100,1650
B={
"The Opera Game":"Morphy played this in a box at the Paris Opera against two amateurs consulting together. Every piece joins the attack, and it is still the classic lesson in fast development.",
"The Immortal Game":"A casual game in which Anderssen gave up a bishop, both rooks and his queen, then mated with three minor pieces.",
"The Evergreen Game":"Anderssen again, a year after the Immortal Game. The queen sacrifice leads to a mate delivered by two bishops and a pawn.",
"Lasker's Double Bishop Sacrifice":"The first famous example of giving up both bishops to strip the king bare. Lasker was 20 years old.",
"Rubinstein's Immortal":"Rubinstein leaves his queen hanging and keeps offering more. Many call it the finest combination ever played.",
"The Game of the Century":"Bobby Fischer was 13 when he let his queen go and hunted down one of America’s best players with rook, bishops and knight.",
"The King Walk":"A queen sacrifice drags Black’s king from g8 all the way to g1, where White’s own king steps aside to give mate.",
"Réti's Double Check":"An 11-move win. White’s queen lures the king into a double check, the one kind of check that can’t be blocked.",
"Alekhine's Masterpiece":"Alekhine counted this among his two best games. The attack only ends when a loose bishop falls in the endgame.",
"Kasparov's Immortal":"Kasparov’s rook sacrifices chase Black’s king across the whole board. It is widely voted the best game of its era.",
"The Battle of Hastings":"White’s rook offers itself on the seventh rank again and again. Von Bardeleben walked out of the hall and let his clock run down.",
"The Shower of Gold":"Marshall put his queen where three pieces could take her. Legend says spectators threw gold coins on the board.",
"Anand's Modern Immortal":"Anand echoed Rubinstein’s 1907 masterpiece more than a century later, with both bishops raking the white king.",
"Légal's Mate":"A trap from 1750 that still wins games today. White gives up the queen and mates with minor pieces.",
"The Windmill":"Torre’s bishop and rook work like a mill: check, capture, check, capture. A former world champion could only watch.",
"Fischer's Match Masterpiece":"Game 6 of the 1972 title match. Spassky joined the audience in applauding his opponent.",
"Morphy's Queen Sacrifice":"Morphy gives up his queen for a bishop to wreck White’s kingside, and his rook and bishops do the rest.",
"Botvinnik's Combination":"Botvinnik deflects the queen with a bishop, then sacrifices a knight so his passed pawn can run.",
"Short's King March":"With every piece on the board, Short calmly walks his king up to help give mate.",
"Deep Blue Beats Kasparov":"The deciding game of the 1997 rematch: the first time a computer beat a reigning world champion in a match. It took 19 moves.",
"Capablanca's Back-Rank Shot":"One quiet queen move ends the game at once. White can’t guard both the rook and the back rank.",
"Fischer's Brilliancy":"Grandmasters commenting on the game thought White was winning. Then Byrne resigned.",
"The Polish Immortal":"Najdorf gave up all four of his minor pieces and mated with a pawn.",
"Euwe's Rook Lure":"Euwe offers a rook in the corner to pull White’s queen away, then strikes on the other side.",
"Nezhmetdinov's Queen Sacrifice":"Nezhmetdinov gave up his queen to drag the king into the middle, and later called it the game of his life.",
"Greco's Queen Sacrifice":"From the 400-year-old manuscripts of Gioachino Greco. White lets the queen go for a pawn and a bishop mate.",
"Wei Yi's Immortal":"The Chinese prodigy was 16 when he pulled Black’s king across the board with a chain of sacrifices.",
"Réti’s King Maneuver":"The king looks hopelessly late, yet one diagonal walk chases the enemy pawn and helps its own at the same time.",
"The Saavedra Position":"Thought to be a draw until a priest in Glasgow spotted the last trick: don’t make a queen.",
"Morphy’s Mate in Two":"A tiny problem credited to Morphy as a boy. The first move gives away the rook.",
"The Pawn Breakthrough":"Three pawns against three with the kings far away. One sacrifice, then another, and a pawn gets through.",
"Shirov’s Impossible Bishop":"Shirov simply puts his bishop where it can be taken, all to win a single step for his king.",
}
def nm(s):
    s=re.sub(r' [A-Z]{3}$','',s)
    m=re.match(r'^([^,]+), ?([^,]+)(, Dr\.)?$',s); s=f'{m[2]} {m[1]}' if m else s
    return ' '.join(s.split())
R=json.load(open(H+'/data/final.json'))
seen=set();U=[]
for r in R:
    k=(r['w'],r['b'],tuple(r['l'])[-1],r['y'])
    if r['_n'] or k not in seen:U.append(r)
    seen.add(k)
R=U
order=[l[1:].split('|')[0].strip() for l in open(H+'/famous_games.txt') if l[0]=='@']+[k for k in B if '’s' in k or k in('The Saavedra Position','The Pawn Breakthrough')]
for r in R:
    r['d']='easy' if r['r']<EASY else 'normal' if r['r']<HARD else 'hard'
fam=collections.defaultdict(list)
for r in R:
    if r['_n']:fam[r['_n']].append(r)
G=[];idx={}
for n in dict.fromkeys(order):
    if n in fam:
        r=fam[n][0];assert n in B,n
        idx[n]=len(G);G.append(dict(name=n.replace("'",'’'),white=r['w'],black=r['b'],event=r['e'],year=r['y'],blurb=B[n]))
assert set(fam)==set(idx),set(fam)-set(idx)
out=[]
for r in sorted(R,key=lambda r:(r['r'],r['id'])):
    o={k:v for k,v in r.items() if k[0]!='_'}
    o['w'],o['b'],o['e']=nm(r['w']),nm(r['b']),re.sub(r' - \d{4}$','',r['e'])
    if o['y'].startswith('?'):o['y']=''
    if r['_n']:o['c']=idx[r['_n']]
    out.append((r['_ply'],o))
# famous sets must play in game order, levels in rating order
out=[o for _,o in out]
for g in G:g['ids']=[r['id'] for r in sorted(fam[next(k for k in idx if G[idx[k]] is g)],key=lambda r:r['_ply'])]
f=H+'/../app/src/main/assets/puzzles.js'
with open(f,'w') as w:
    w.write('// generated by tools/emit.py\nconst GAMES='+json.dumps(G,ensure_ascii=False)+';\nconst PUZZLES=[\n'+',\n'.join(json.dumps(o,ensure_ascii=False,separators=(',',':')) for o in out)+'\n];\n')
print(len(out),collections.Counter(o['d'] for o in out),len(G),'famous');print(collections.Counter(t for o in out for t in o['t']))
