// Ranges in a validated, serialized case array. Values in strings are never
// treated as delimiters. This allows changing one case without encoding every
// other case again, and retaining the exact bytes of all unmodified cases.
export function caseRowRanges(raw) {
  if(typeof raw!=="string") return null;
  let i=0;
  const skip=()=>{ while(i<raw.length && /\s/.test(raw[i])) i++; };
  skip();
  if(raw[i++]!=='[') return null;
  skip();
  const ranges=[];
  if(raw[i]===']') { i++; skip(); return i===raw.length?ranges:null; }
  while(i<raw.length) {
    skip();
    if(raw[i]!=='{') return null;
    const start=i;
    const stack=[];
    let string=false, escaped=false;
    for (;i<raw.length;i++) {
      const c=raw[i];
      if(string) {
        if(escaped){escaped=false;continue;}
        if(c==='\\'){escaped=true;continue;}
        if(c==='"')string=false;
        continue;
      }
      if(c==='"'){string=true;continue;}
      if(c==='{'||c==='['){stack.push(c);continue;}
      if(c==='}'||c===']') {
        if(stack.pop()!==(c==='}'?'{':'[')) return null;
        if(!stack.length) break;
      }
    }
    if(i===raw.length || string || stack.length) return null;
    i++;
    ranges.push([start,i]);
    skip();
    if(raw[i]===']'){ i++;skip();return i===raw.length?ranges:null; }
    if(raw[i++]!==',')return null;
  }
  return null;
}
export function spliceCaseRow(raw,ranges,index,replacementJson) {
  const [a,b]=ranges[index]??[];
  if(!Number.isInteger(a)||!Number.isInteger(b)||!replacementJson.startsWith('{')||!replacementJson.endsWith('}')) return null;
  const delta=replacementJson.length-(b-a);
  return {raw:raw.slice(0,a)+replacementJson+raw.slice(b),ranges:delta===0?ranges:ranges.map(([left,right],i)=>
    i<index?[left,right]:i===index?[left,right+delta]:[left+delta,right+delta])};
}
