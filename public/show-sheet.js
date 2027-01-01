const sheet = document.querySelector('.show-sheet');
const mobile = window.matchMedia('(max-width: 700px)');
let startY = null;

document.querySelectorAll('a[data-show]').forEach(link => {
  link.addEventListener('click', event => {
    if (!mobile.matches || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const template = link.closest('li').querySelector('template');
    sheet.querySelector('div').replaceChildren(template.content.cloneNode(true));
    sheet.showModal();
    sheet.scrollTop = 0;
    event.preventDefault();
  });
});

mobile.addEventListener('change', () => sheet.close());
sheet.addEventListener('click', event => {
  if (event.target === sheet && event.clientY < sheet.getBoundingClientRect().top) sheet.close();
});
sheet.addEventListener('touchstart', event => {
  startY = sheet.scrollTop <= 0 ? event.touches[0].clientY : null;
});
sheet.addEventListener('touchend', event => {
  if (startY !== null && event.changedTouches[0].clientY - startY > 65) sheet.close();
});
