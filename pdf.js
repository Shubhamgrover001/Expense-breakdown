/* Builds the monthly PDF statement without any library. */
function pdfSafe(s){return String(s).replace(/₹/g,'Rs.').replace(/[–—−]/g,'-').replace(/[^\x20-\x7E]/g,'').replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)')}
function wrapTxt(s,max){const w=String(s).split(' '),L=[];let c='';w.forEach(x=>{if((c+' '+x).trim().length>max&&c){L.push(c);c=x}else c=(c+' '+x).trim()});if(c)L.push(c);return L.length?L:['']}
function makePdf(st){
 const P=[];let ops='',y=800;
 const np=()=>{P.push(ops);ops='';y=800};
 const ln=h=>{if(y-h<45)np();y-=h};
 const T=(s,x,sz,b)=>{ops+='BT /F'+(b?2:1)+' '+sz+' Tf '+x+' '+y+' Td ('+pdfSafe(s)+') Tj ET\n'};
 const R=(s,xr,sz,b)=>{const t=pdfSafe(s).replace(/\\/g,'');T(s,Math.max(40,xr-t.length*sz*0.53),sz,b)};
 ln(22);T('Expense Statement - '+MN[st.m-1]+' '+st.y,40,18,1);
 ln(14);T('Generated '+new Date().toLocaleDateString('en-IN'),40,9);
 ln(26);T('Summary',40,12,1);
 [['Starting pool',inr(st.pool)],['Total spent',inr(st.spent)],['Remaining',inr(st.rem)],['Active / no-spend days',st.active+' / '+(st.D-st.active)]].forEach(r=>{ln(15);T(r[0],40,10);T(r[1],220,10,1)});
 ln(26);T('By category',40,12,1);
 Object.entries(st.dom).sort((a,b)=>b[1]-a[1]).forEach(([d,v])=>{ln(15);T(d,40,10);R(inr(v),380,10);R((v/Math.max(st.spent,1)*100).toFixed(1)+'%',470,10)});
 ln(26);T('Date by date',40,12,1);
 ln(16);T('Date',40,9,1);T('Day',90,9,1);T('Expenses',130,9,1);R('Total',555,9,1);
 for(let d=1;d<=st.D;d++){
  const k=st.ym+'-'+pad(d),its=st.by[k]||[],dt=new Date(st.y,st.m-1,d);
  const txt=its.length?its.map(i=>(/[A-Za-z0-9]/.test(pdfSafe(i.name))?i.name:i.domain+' item')+' ('+inr(i.amt)+')').join(', '):'No spend';
  const L=wrapTxt(pdfSafe(txt).replace(/\\\(/g,'(').replace(/\\\)/g,')'),72);
  L.forEach((l,j)=>{ln(j?11:15);if(j===0){T(d+' '+MN[st.m-1].slice(0,3),40,9);T(WD[dt.getDay()],90,9);if(its.length)R(inr(st.dayTot(d)),555,9,1)}T(l,130,9)});
 }
 np();
 let out='%PDF-1.4\n';const offs=[],n=P.length,kids=[];
 const obj=(i,b)=>{offs[i]=out.length;out+=i+' 0 obj\n'+b+'\nendobj\n'};
 for(let i=0;i<n;i++)kids.push((5+i*2)+' 0 R');
 obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
 obj(2,'<< /Type /Pages /Kids ['+kids.join(' ')+'] /Count '+n+' >>');
 obj(3,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
 obj(4,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
 P.forEach((c,i)=>{obj(5+i*2,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+(6+i*2)+' 0 R >>');obj(6+i*2,'<< /Length '+c.length+' >>\nstream\n'+c+'endstream')});
 const xr=out.length,N=5+n*2;
 out+='xref\n0 '+N+'\n0000000000 65535 f \n';for(let i=1;i<N;i++)out+=String(offs[i]).padStart(10,'0')+' 00000 n \n';
 out+='trailer\n<< /Size '+N+' /Root 1 0 R >>\nstartxref\n'+xr+'\n%%EOF';
 const u=new Uint8Array(out.length);for(let i=0;i<out.length;i++)u[i]=out.charCodeAt(i)&255;
 return new Blob([u],{type:'application/pdf'});
}
