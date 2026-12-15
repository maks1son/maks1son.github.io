// An index belongs to the mounted list. Case data, formulas and the
// workspace never depend on the cached representation of its cards.
export function createCabinetIndex(cases) {
  const lower = value => String(value ?? '').toLocaleLowerCase('ru');
  const records = cases.map(row=>({row,
    labels:[row.number,row.objectData?.address,row.objectData?.client].map(lower),
  }));
  return (status,query='') => {
    const term=lower(query);
    return records.filter(({row,labels})=>
      (status==='all' || row.status===status) &&
      (!term.trim() || labels.some(label=>label.includes(term)))
    ).map(({row})=>row);
  };
}
export function reconcileCabinet(grid,desired) {
  const keep=new Set(desired);
  for(const node of [...grid.children]) if (!keep.has(node)) node.remove();
  // Already mounted cards (along with their own focus and event handlers)
  // survive a search/filter whenever they still match.
  let cursor=grid.firstElementChild;
  for(const node of desired) {
    if(node!==cursor) grid.insertBefore(node,cursor);
    cursor=node.nextElementSibling;
  }
}
