export function paginationMarkup(prefix, label, resultsId) {
  return `<nav class="list-pagination" id="${prefix}-pagination" aria-label="${label}" hidden>
    <button type="button" class="small" id="${prefix}-previous" aria-controls="${resultsId}">Anterior</button>
    <span id="${prefix}-page" role="status"></span>
    <button type="button" class="small" id="${prefix}-next" aria-controls="${resultsId}">Siguiente</button>
  </nav>`;
}

export function initPagination(root, prefix, results, pageSize, renderItems) {
  const nav = root.querySelector('#' + prefix + '-pagination');
  const previous = nav.querySelector('#' + prefix + '-previous');
  const next = nav.querySelector('#' + prefix + '-next');
  const status = nav.querySelector('#' + prefix + '-page');
  let page = 1;
  let items = [];

  function render() {
    const pageCount = Math.ceil(items.length / pageSize);
    const start = (page - 1) * pageSize;
    nav.hidden = pageCount <= 1;
    status.textContent = nav.hidden ? '' : `Página ${page} de ${pageCount}`;
    previous.disabled = page === 1;
    next.disabled = page >= pageCount;
    renderItems(items.slice(start, start + pageSize), page);
  }

  function changePage(offset) {
    page += offset;
    render();
    results.focus();
  }

  previous.addEventListener('click', () => changePage(-1));
  next.addEventListener('click', () => changePage(1));

  return (filteredItems, initialPage = 1) => {
    items = filteredItems;
    page = Math.max(1, Math.min(initialPage, Math.ceil(items.length / pageSize)));
    render();
  };
}
