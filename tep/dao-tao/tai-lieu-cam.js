(() => {
  const find = id => document.getElementById(id);
  const rows = JSON.parse(find('cam-split-data').textContent);
  const kind = find('cam-split-kind'), search = find('cam-query'), table = find('cam-split-rows');
  const previous = find('cam-prev'), next = find('cam-next');
  const perPage = 25;
  let page = 1;

  function render() {
    const term = search.value.trim().toLowerCase();
    const matches = rows.filter(row => (kind.value === 'all' || row[0] === kind.value) && row.join(' ').toLowerCase().includes(term));
    const pages = Math.max(1, Math.ceil(matches.length / perPage));
    page = Math.min(pages, page);
    const content = document.createDocumentFragment();
    for (const row of matches.slice((page - 1) * perPage, page * perPage)) {
      const tr = document.createElement('tr');
      for (const value of row) tr.insertCell().textContent = value;
      content.append(tr);
    }
    table.replaceChildren(content);
    find('cam-split-count').textContent = matches.length
      ? `${matches.length.toLocaleString('vi-VN')} ảnh · Trang ${page}/${pages}` : 'Không tìm thấy ảnh phù hợp';
    previous.disabled = page <= 1;
    next.disabled = page >= pages;
  }

  for (const field of [kind, search]) field.addEventListener('input', () => { page = 1; render(); });
  previous.addEventListener('click', () => { page--; render(); });
  next.addEventListener('click', () => { page++; render(); });
  const show = hash => {
    const panel = find(hash.slice(1));
    if (panel?.classList.contains('cam-preview')) panel.open = true;
  };
  document.querySelectorAll('a[href^="#cam-"]').forEach(link => {
    link.addEventListener('click', () => show(link.hash));
  });
  if (location.protocol === 'file:') {
    for (const name of ['CDGuard_Cam_AI_1_Slide.pptx','anh-la-sau-rieng-nguon.zip','cam-model.onnx']) {
      const local = 'tep/dao-tao/' + name;
      const link = document.querySelector(`a[href="${local}"]`);
      if (link) link.href = 'http://127.0.0.1:4317/' + local;
    }
  }
  show(location.hash);
  render();
})();
