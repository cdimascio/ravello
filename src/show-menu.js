const header = document.querySelector('.site-header');
const menu = header.querySelector('.menu');
const navigation = header.querySelector('nav');

function expand(open) {
  menu.setAttribute('aria-expanded', String(open));
  navigation.dataset.open = String(open);
}

menu.addEventListener('click', () => expand(navigation.dataset.open !== 'true'));
header.addEventListener('focusout', event => {
  if (!header.contains(event.relatedTarget)) expand(false);
});
header.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    expand(false);
    menu.focus();
  }
});
