(() => {
  if (typeof HTMLDialogElement === 'undefined') return;

  const style = document.createElement('style');
  style.textContent = `
    .cdg-photo-dialog{padding:0;width:min(96vw,115rem);max-width:none;max-height:94dvh;border:1px solid #345a4c;border-radius:14px;color:#17392d;background:#f5faf7;overflow:auto}
    .cdg-photo-dialog::backdrop{background:#0b201bd9}
    .cdg-photo-header{position:sticky;top:0;display:flex;align-items:center;justify-content:space-between;gap:.75rem;padding:.65rem .85rem;background:#f5faf7;z-index:1}
    .cdg-photo-header h2{margin:0;font-size:1rem}
    .cdg-photo-header button{min-height:44px;flex-shrink:0;padding:.45rem .7rem;background:#164f3c;color:#fff;border:0;border-radius:8px;font:inherit;font-weight:700;cursor:pointer}
    .cdg-photo-dialog img{display:block;max-width:100%;max-height:calc(94dvh - 5rem);width:auto;height:auto;object-fit:contain;margin:0 auto .65rem}
    .cdg-photo-dialog [hidden]{display:none!important}
    .cdg-photo-dialog [role="status"]{padding:.75rem;text-align:center}
  `;
  document.head.append(style);

  const dialog = document.createElement('dialog');
  dialog.className = 'cdg-photo-dialog';
  dialog.setAttribute('aria-labelledby', 'cdg-photo-title');
  dialog.innerHTML = '<div class="cdg-photo-header"><h2 id="cdg-photo-title"></h2><button type="button" autofocus>Đóng ảnh</button></div><img alt=""><p role="status" hidden>Chưa đọc được ảnh này. Bấm Đóng ảnh để quay lại.</p>';
  document.body.append(dialog);
  const image = dialog.querySelector('img');
  const title = dialog.querySelector('h2');
  const status = dialog.querySelector('[role="status"]');
  const closeButton = dialog.querySelector('button');
  let opener, savedOverflow;

  const close = () => {
    if (history.state?.cdguardPhotoPreview) history.back();
    else dialog.close();
  };

  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (!link || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
      link.hasAttribute('download') || !/^tep\/dao-tao\/.+\.(?:png|jpe?g|webp)$/i.test(link.getAttribute('href'))) return;
    event.preventDefault();
    opener = link;
    title.textContent = link.getAttribute('aria-label') || link.querySelector('img')?.alt || link.textContent.trim() || 'Xem ảnh';
    image.alt = link.querySelector('img')?.alt || title.textContent;
    status.hidden = true;
    image.hidden = false;
    image.src = link.href;
    savedOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    try { history.pushState({ cdguardPhotoPreview: true }, ''); }
    catch { /* The close button also works when local history is restricted. */ }
  });

  image.addEventListener('error', () => { image.hidden = true; status.hidden = false; });
  closeButton.addEventListener('click', close);
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  window.addEventListener('popstate', () => { if (dialog.open) dialog.close(); });
  dialog.addEventListener('close', () => {
    image.removeAttribute('src');
    document.body.style.overflow = savedOverflow;
    opener?.focus({ preventScroll: true });
  });
})();
