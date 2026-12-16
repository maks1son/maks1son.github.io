// An index belongs to the mounted list. Case data, formulas and the
// workspace never depend on the cached representation of its cards.
export function createCabinetIndex(cases) {
  const lower = value => String(value ?? '').toLocaleLowerCase('ru');
  const records = cases.map(row=>({row,
    labels:[row.number,row.objectData?.address,row.objectData?.client].map(lower),
  }));
  return (status,query='') => {
    const term=lower(query).trim();
    return records.filter(({row,labels})=>
      (status==='all' || row.status===status) &&
      (!term || labels.some(label=>label.includes(term)))
    ).map(({row})=>row);
  };
}
export function reconcileCabinet(grid,desired) {
  const keep=new Set(desired);
  for(const node of [...grid.children]) if (!keep.has(node)) node.remove();
  // Already mounted cards (along with their own focus and event handlers)
  // survive a search/filter whenever they still match.
  let cursor=grid.firstElementChild;
  for(let i=0;i<desired.length;i++) {
    const node=desired[i];
    if(node===cursor) { cursor=node.nextElementSibling; continue; }
    // Insert a contiguous range in one DOM mutation. The nodes already on
    // screen retain focus/listeners. Keep single moves for arbitrary orders.
    if(!node.parentNode && grid.ownerDocument && i+1<desired.length && !desired[i+1].parentNode) {
      const fragment=grid.ownerDocument.createDocumentFragment();
      fragment.append(node);
      while(i+1<desired.length && !desired[i+1].parentNode) fragment.append(desired[++i]);
      grid.insertBefore(fragment,cursor);
    } else {
      grid.insertBefore(node,cursor);
      cursor=node.nextElementSibling;
    }
  }
}
