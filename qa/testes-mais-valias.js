/* node qa/testes-mais-valias.js (na raiz do repositório): compara o simulador com um cálculo independente */
const fs=require('fs');const el=()=>({setAttribute(){},getAttribute(){},addEventListener(){},classList:{toggle(){},add(){},remove(){}},style:{},value:''});
global.window={location:{search:'',pathname:'',origin:''}};global.document={getElementById:()=>el(),querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){}};global.setTimeout=()=>{};
eval(fs.readFileSync('tabelas-irs/simulador-mais-valias.js','utf8'));const S=window.__lfMvSimular;
// independente: taxas medias + parcela (metodo do art. 68)
const C={};fs.readFileSync('tabelas-irs/simulador-mais-valias.js','utf8').match(/COEF_2026 = \{([^}]*)/)[1].split(',').forEach(x=>{const[a,b]=x.split(':');C[a]=+b});
const L={2026:[8342,12587,17838,23089,29397,43090,46566,86634],2027:[8666,13075,18530,23985,30538,44762,48373,89995]},T=[12.2,15.2,20.7,23.6,30.6,34.6,43.1,44.6,48],SO={2026:80000,2027:89995};
const irs=(y,v)=>{let t=v*T[0]/100;for(let i=0;i<8;i++)t+=Math.max(0,v-L[y][i])*(T[i+1]-T[i])/100;return t+Math.max(0,v-SO[y])*.025+Math.max(0,v-250000)*.025};
const col=(y,v,c)=>c?2*irs(y,v/2):irs(y,v);const r=(a,b)=>Math.round(a+Math.random()*(b-a)),p=a=>a[Math.floor(Math.random()*a.length)];
let bad=0,N=30000,ben={};for(let k=0;k<N;k++){const y=p([2026,2027]),d={ano:y,anoAq:r(1989,y),quota:p([1,1,.5,.25]),preco:p([300000,300001,500000,500001,r(50000,900000)]),aquisicao:r(20000,400000),despesas:r(0,50000),emprestimo:p([0,r(0,300000)]),reinvestimento:p([0,r(0,600000)]),rc:r(0,300000),conjunta:p([true,false]),hpp:p([true,false]),habitacao:p([true,false]),reinvestir:p([true,false]),tipo:p(['hpp','reforma','arrendamento','credito'])};
const x=S(d);const q=d.quota,g=d.preco*q-d.aquisicao*q*(y-d.anoAq>=2?C[d.anoAq]:1)-d.despesas*q;let ex=0,f=.5;const n=y===2027&&!d.hpp;let tot=false;
if(g>0){if(n&&d.habitacao&&d.preco<=300000){ex=g;tot=true}else if(n&&d.habitacao&&d.preco<=500000)f=.25;
const ok=d.tipo==='arrendamento'||(d.hpp&&(d.tipo==='hpp'||d.tipo==='reforma'))||(d.tipo==='credito'&&n&&d.preco<=300000);
if(!tot&&d.reinvestir&&ok){const B=Math.max(0,d.preco*q-d.emprestimo*q);if(B>0){ex=g*Math.min(1,d.reinvestimento/B);if(d.tipo==='credito')ex=Math.min(ex,50000)}}}
const e=Math.max(0,col(y,d.rc+Math.max(0,g-ex)*f,d.conjunta)-col(y,d.rc,d.conjunta));ben[x.beneficio]=(ben[x.beneficio]||0)+1;if(Math.abs(e-x.irs)>.01||!isFinite(x.irs)){bad++;if(bad<4)console.log(d,e,x.irs)}}
console.log('casos',N,'erros',bad,ben);
console.log('base 2026',S({ano:2026,anoAq:2015,quota:1,preco:250000,aquisicao:150000,despesas:15000,emprestimo:0,reinvestimento:0,rc:25000,hpp:true}).irs,'media 7.o',irs(2027,48373)/48373);
