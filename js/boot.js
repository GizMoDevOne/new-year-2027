// index.html is written as a plain letter, readable without any script. This file runs
// before the first image and hides that version. When js/main.js could not start, by the
// time the page has loaded, the plain letter comes back.
const page = document.documentElement;
page.classList.remove('is-plain');
window.addEventListener('load', () => {
  page.classList.toggle('is-plain', !page.classList.contains('is-live'));
});
