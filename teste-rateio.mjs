import { acertar, dividir } from "./calc.js";
import assert from "node:assert";
assert.deepEqual(dividir(100, [{id:"a",dias:1},{id:"b",dias:1},{id:"c",dias:1}]), {a:34,b:33,c:33});
assert.deepEqual(dividir(1000, [{id:"a",dias:4},{id:"b",dias:1}]), {a:500,b:500});
for (let t=0;t<2000;t++){const p=[..."abcdef"].map(id=>({id}));
 const d=Array.from({length:4},(_,n)=>({titulo:"d"+n,pagador_id:p[Math.random()*6|0].id,itens:[{valor:(Math.random()*90000|0)-5000,todos:Math.random()<.5,pessoas:["a","c","f"]}]}));
 const r=acertar(p,d), s=Object.fromEntries(p.map(x=>[x.id,r.porPessoa[x.id].pagou-r.porPessoa[x.id].deve]));
 assert.equal(Object.values(r.porPessoa).reduce((a,x)=>a+x.deve,0), r.total);
 for(const x of r.pix){s[x.de]+=x.valor;s[x.para]-=x.valor;assert.equal(x.detalhes.reduce((a,y)=>a+y.valor,0),x.valor)}
 assert.ok(Object.values(s).every(v=>v===0));}
console.log("rateio ok");
const q=[{id:"a",dias:1},{id:"b",dias:1},{id:"c",dias:1}];
const x=acertar(q,[{pagador_id:"a",itens:[{valor:-100,todos:true,pessoas:[]},{valor:1000,todos:false,pessoas:["a","b"]}]}]);
assert.deepEqual([x.porPessoa.a.deve,x.porPessoa.b.deve,x.porPessoa.c.deve],[450,450,0]);
console.log("desconto ok");
const z=[{id:"a"},{id:"b"}], dz=[{titulo:"t",pagador_id:"a",itens:[{valor:1000,todos:true,pessoas:[]}]}];
assert.equal(acertar(z,dz,[{de_id:"b",para_id:"a",valor:500}]).pix.length,0);
assert.equal(acertar(z,dz,[{de_id:"b",para_id:"a",valor:200}]).pix[0].valor,300);
assert.deepEqual(acertar(z,[],[{de_id:"b",para_id:"a",valor:200}]).pix.map(t=>[t.de,t.para,t.valor]),[["a","b",200]]);
console.log("quitacao ok");
