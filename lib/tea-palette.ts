export function teaPalette(teaType:string){
 const name=teaType.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/đ/g,'d').replace(/\s+/g,' ').trim();
 if(name.includes('oolong')||name.includes('o long'))return {color:'#8A6A37',background:'#F8EED9'};
 if(name.includes('shan tuyet'))return {color:'#698278',background:'#F0F3F0'};
 if(name.includes('tra den')||name==='black tea')return {color:'#8E4635',background:'#F9E9E2'};
 if(name.includes('tra xanh')||name==='green tea')return {color:'#3D8451',background:'#E8F4E8'};
 return {color:'var(--primary)',background:'var(--light)'};
}
