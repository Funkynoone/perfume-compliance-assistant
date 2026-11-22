import sys, openpyxl
wb=openpyxl.load_workbook(sys.argv[1],data_only=True,read_only=True)
rows=list(wb.active.iter_rows(min_row=3,max_col=40,values_only=True))
h=rows[0]; data={r[0]:r for r in rows[1:] if r[0]}
exp={'048':0.11,'023':1.5,'037':4.7,'021':0.60,'042':6.5,'059':2.6,'028':3.8,'068':20,'077':0.043,'063':30}
ok=True
for k,v in exp.items():
    r=data.get('IFRA_STD_'+k); got=r[22] if r else None
    flag='OK ' if got is not None and abs(float(got)-v)<1e-9 else 'DIFF'
    ok&=flag=='OK '
    print(flag,k,(r[6] if r else None)[:40] if r else None,'expected',v,'got',got,'amd',r[1] if r else None)
from collections import Counter
print(Counter(r[10] for r in rows[1:] if r[0]))
print(Counter(r[1] for r in rows[1:] if r[0]))
print('ALL MATCH' if ok else 'MISMATCH')
# fixture CAS lookup
cas={'Isoeugenol':'97-54-1','Raspberry ketone':'5471-51-2','Linalool':'78-70-6','Ambroxan':'6790-58-5','Tonalid':'1506-02-1','Hedione':'24851-98-7','Nootkatone':'4674-50-4','Ethyl vanillin':'121-32-4','Ethyl maltol':'4940-11-8','Heliotropin':'120-57-0','Geranyl acetate':'105-87-3','Neryl acetate':'141-12-8','Linalyl acetate':'115-95-7','Ethylene brassylate':'105-95-3','Melonal':'106-72-9','Dihydromyrcenol':'18479-58-8','Fructone':'6413-10-1','Ethyl butyrate':'105-54-4','Hexyl acetate':'142-92-7','Z3-hexenol':'928-96-1','Z3-hexenyl salicylate':'65405-77-8','gamma-undecalactone':'104-67-6','gamma-octalactone':'104-50-7','DMBCA':'151-05-3','Styralyl acetate':'93-92-5','Ambrettolide':'28645-51-4','Florol':'63500-71-0'}
print('--- CAS lookups (CAS values are from memory [U]; match is only against IFRA sheet) ---')
for n,c in cas.items():
    hits=[(r[0],r[6][:35],r[10],r[22]) for r in rows[1:] if r[0] and r[7] and c in str(r[7]).split('\n')]
    print(n,c,hits)
