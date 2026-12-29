"""Original piece set. Writes app/src/main/assets/pieces.css"""
import base64,os,sys
H=os.path.dirname(os.path.abspath(__file__))
base='<path d="M22 90 Q20 78 32 75 H68 Q80 78 78 90 Q78 92 76 92 H24 Q22 92 22 90Z"/>'
S={
'P':'<path d="M34 78 Q43 68 43 50 H57 Q57 68 66 78Z"/><path d="M36 53 Q34 45 42 44 H58 Q66 45 64 53Z"/><circle cx="50" cy="32" r="15.5"/><path d="M25 90 Q24 77 36 74 H64 Q76 77 75 90 Q75 92 73 92 H27 Q25 92 25 90Z"/>',
'R':'<path d="M31 78 L35 42 H65 L69 78Z"/><path d="M26 16 Q26 13 29 13 H37 V21 H44.500 V13 H55.500 V21 H63 V13 H71 Q74 13 74 16 V36 Q74 44 66 44 H34 Q26 44 26 36Z"/>'+base,
'B':'<path d="M34 78 Q42 70 42 58 H58 Q58 70 66 78Z"/><path d="M50 16 Q72 31 70 47 Q69 57 60 60 H40 Q31 57 30 47 Q28 31 50 16Z"/><path class="n" d="M54 41 L63 27"/><circle cx="50" cy="13" r="6.500"/><path d="M34 63 Q34 57 40 57 H60 Q66 57 66 63 Q66 66 62 66 H38 Q34 66 34 63Z"/>'+base,
'N':'<path d="M29 78 Q29 66 40 57 Q46 51 45 47 Q38 51 34 56 Q30 61 25 59 L18 53 Q15 50 18 45 L30 27 Q34 20 39 18 L40 9 Q41 7 43 9 L50 16 Q78 22 76 58 Q75 70 72 78Z"/><circle class="e" cx="39.500" cy="32" r="3.600"/><path class="n" d="M59 26 Q68 36 66 54"/>'+base,
'Q':'<path d="M31 76 L17 34 Q17 30 21 32 L35 49 L36 25 Q38 21 41 25 L50 46 L59 25 Q62 21 64 25 L65 49 L79 32 Q83 30 83 34 L69 76Z"/><circle cx="17" cy="29" r="6"/><circle cx="37" cy="19" r="6"/><circle cx="63" cy="19" r="6"/><circle cx="83" cy="29" r="6"/><path d="M29 71 Q29 65 35 65 H65 Q71 65 71 71 V77 H29Z"/>'+base,
'K':'<path d="M45.500 6 H54.500 V13 H61.500 V21.500 H54.500 V32 H45.500 V21.500 H38.500 V13 H45.500Z"/><path d="M31 76 L18 51 Q13 36 27 32 Q41 29 50 42 Q59 29 73 32 Q87 36 82 51 L69 76Z"/><path class="n" d="M50 45 V63"/><path d="M29 72 Q29 65 35 65 H65 Q71 65 71 72 V78 H29Z"/>'+base,
}
C={'w':('#ffffff','#d9d6d1','#4b4845','#4b4845'),'b':('#6b6764','#474442','#242220','#dedbd7')}
def svg(c,p):
    a,z,o,d=C[c]
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="25" y1="0" x2="78" y2="0"><stop offset=".55" stop-color="{a}"/><stop offset="1" stop-color="{z}"/></linearGradient></defs>'
     f'<style>.n{{fill:none;stroke:{o};stroke-width:4}}.e{{fill:{d};stroke:none}}</style>'
     f'<g fill="url(#g)" stroke="{o}" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">{S[p]}</g></svg>')
if __name__=='__main__':
    out=[]
    for c in 'wb':
        for p in S:
            out.append(f'.{c}{p}{{background-image:url("data:image/svg+xml;base64,{base64.b64encode(svg(c,p).encode()).decode()}")}}')
    f=H+'/../app/src/main/assets/pieces.css';os.makedirs(os.path.dirname(f),exist_ok=True)
    open(f,'w').write('\n'.join(out)+'\n')
