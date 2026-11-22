"""Phase 0 coverage test: fixture CAS vs EFSA OpenFoodTox v6 (Zenodo 8120114).
CAS numbers are fixture inputs from memory [U]; verify against SDS."""
import sys, re, warnings, openpyxl, collections
def dec(v):
    return re.sub(r'_x([0-9A-Fa-f]{4})_',lambda m:chr(int(m.group(1),16)),v) if isinstance(v,str) else v

warnings.filterwarnings('ignore')
d=sys.argv[1]
CAS={'Hedione':'24851-98-7','OTNE (Iso E Super)':'54464-57-2','Helional':'1205-17-0','Coumarin':'91-64-5','Isoeugenol':'97-54-1','Damascenone':'23696-85-7','Cashmeran':'33704-61-9','Geraniol':'106-24-1','Hexyl salicylate':'6259-76-3','alpha-Isomethyl ionone':'127-51-5','Linalool':'78-70-6','Ambroxan':'6790-58-5','Tonalid':'1506-02-1','Ethyl vanillin':'121-32-4','Ethyl maltol':'4940-11-8','Heliotropin':'120-57-0','Geranyl acetate':'105-87-3','Neryl acetate':'141-12-8','Linalyl acetate':'115-95-7','Ethylene brassylate':'105-95-3','Melonal':'106-72-9','Dihydromyrcenol':'18479-58-8','Fructone':'6413-10-1','Ethyl butyrate':'105-54-4','Hexyl acetate':'142-92-7','cis-3-Hexenol':'928-96-1','cis-3-Hexenyl salicylate':'65405-77-8','gamma-Undecalactone':'104-67-6','gamma-Octalactone':'104-50-7','DMBCA':'151-05-3','Styralyl acetate':'93-92-5','Nootkatone':'4674-50-4','Raspberry ketone':'5471-51-2','Ambrettolide':'28645-51-4','Florol':'63500-71-0'}
ws=openpyxl.load_workbook(d+'/SubstanceCharacterisation_KJ_2023.xlsx',read_only=True).active
sub=collections.defaultdict(set)
for r in ws.iter_rows(min_row=2,values_only=True):
    if r[3]: sub[dec(str(r[3])).strip()].add(dec(r[0]))
ws=openpyxl.load_workbook(d+'/ReferencePoints_KJ_2023.xlsx',read_only=True).active
rp=collections.defaultdict(list)
for r in ws.iter_rows(min_row=2,values_only=True): rp[dec(r[0])].append(tuple(dec(x) for x in r))
print('| Material | CAS [U] | In OFT | Reference points | Human-health NOAEL-type, mg/kg bw/d, oral/dermal | Example |\n|---|---|---|---|---|---|')
n_sub=n_use=0
for name,c in CAS.items():
    ids=sub.get(c,set()); pts=[p for i in ids for p in rp.get(i,[])]
    use=[p for p in pts if p[4]=='Human health' and str(p[9]).upper() in ('NOAEL','LOAEL','BMDL','BMD') and str(p[12]).strip()=='mg/kg bw/day' and str(p[5]).lower() in ('subchronic','chronic/long term toxicity','reproductive toxicity','developmental toxicity','carcinogenicity') and str(p[7]).lower().startswith(('oral','dermal'))]
    n_sub+=bool(ids); n_use+=bool(use)
    ex=f"{use[0][9]} {use[0][11]} {use[0][12]} ({use[0][6]}, {use[0][7]}, {use[0][8]}d, {use[0][1]} {use[0][2]})" if use else ''
    print(f"| {name} | {c} | {'yes' if ids else 'no'} | {len(pts)} | {len(use)} | {ex} |")
print(f'\nIn OpenFoodTox: {n_sub}/{len(CAS)}; with candidate repeated-dose PoD: {n_use}/{len(CAS)}')
