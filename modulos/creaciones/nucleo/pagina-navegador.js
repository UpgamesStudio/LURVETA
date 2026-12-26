{for(const q of document.querySelectorAll('.quiz')){const f=[...q.querySelectorAll('fieldset')],m=q.querySelector('.marca');let ok=0,n=0;
q.addEventListener('change',e=>{const s=e.target.closest('fieldset');if(s.dataset.h)return;s.dataset.h=1;n++;const c=+s.dataset.c,v=+e.target.value;if(v===c)ok++;
s.querySelectorAll('label').forEach((l,i)=>{const r=l.firstChild;r.disabled=r!==e.target;if(i===c)l.className='bien';else if(i===v)l.className='mal'});
const p=s.querySelector('.porque');p.hidden=false;p.setAttribute('role','status');p.textContent=(v===c?'Correcto. ':'No es esa. ')+p.dataset.t;
if(n===f.length)m.textContent=`Acertaste ${ok} de ${n}.`})}}
