const dishes = [...document.querySelectorAll('article')];
const filters = document.querySelector('#filters');
const result = document.querySelector('#result');
const noMatch = document.querySelector('#no-match');
const dishName = dish => dish.querySelector('h3').textContent;

function filterMenu() {
  const { course, cuisine, chef } = Object.fromEntries(new FormData(filters));
  let shown = 0;
  for (const dish of dishes) {
    const [courseTag, cuisineTag] = dish.querySelector('.tags').children;
    dish.hidden = Boolean((course && courseTag.textContent !== course) ||
      (cuisine && cuisineTag.textContent !== cuisine) ||
      (chef && dish.querySelector('.chef')?.textContent !== chef));
    if (!dish.hidden) shown++;
  }
  for (const section of document.querySelectorAll('section')) {
    section.hidden = !section.querySelector('article:not([hidden])');
  }
  result.textContent = shown === 1 ? '1 dish' : shown + ' dishes';
  noMatch.hidden = shown !== 0;
}

filters.hidden = false;
filters.addEventListener('change', filterMenu);
document.querySelector('#clear-filters').addEventListener('click', () => {
  filters.reset();
  filterMenu();
  filters.querySelector('input:checked').focus();
});
filterMenu();

// The carousel contains only the photos belonging to the open dish.
const viewer = document.querySelector('#viewer');
const slides = viewer.querySelector('#slides');
const dots = viewer.querySelector('#photo-dots');
const position = viewer.querySelector('#position');
const story = viewer.querySelector('#dish-story');
const markdown = window.markdownit?.({ html: false, breaks: true });
let storyRequest;
let current = 0;

async function loadStory(path) {
  storyRequest?.abort();
  story.replaceChildren();
  if (!path) return;

  // Browsers restrict fetch() for pages opened directly from disk.
  if (location.protocol === 'file:') {
    const link = document.createElement('a');
    link.href = path;
    link.textContent = path.split('/').pop();
    story.append(link);
    return;
  }

  const request = new AbortController();
  storyRequest = request;
  try {
    const response = await fetch(path, { signal: request.signal, cache: 'no-cache' });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const text = await response.text();
    if (request.signal.aborted || !text.trim()) return;
    if (!markdown) {
      story.textContent = text;
      return;
    }
    // Resolve images relative to the Markdown file before the browser loads them.
    const template = document.createElement('template');
    template.innerHTML = markdown.render(text);
    for (const image of template.content.querySelectorAll('img[src]')) {
      image.src = new URL(image.getAttribute('src'), response.url).href;
    }
    story.replaceChildren(template.content);
  } catch (error) {
    if (!request.signal.aborted) console.warn('Could not load', path, error);
  }
}

viewer.addEventListener('close', () => storyRequest?.abort());

function markPhoto(index) {
  current = index;
  for (const [i, button] of [...dots.children].entries()) {
    button.setAttribute('aria-current', i === index);
  }
  position.textContent = 'Photo ' + (index + 1) + ' of ' + slides.childElementCount;
}

function goToPhoto(index) {
  const slide = slides.children[index];
  if (slide) slides.scrollTo({ left: index * slides.clientWidth, behavior: 'auto' });
}

function openDish(dish) {
  const photos = [...dish.querySelectorAll('.photos img')];
  viewer.querySelector('#caption').textContent = dishName(dish);
  viewer.querySelector('#chinese-name').textContent = dish.querySelector('[lang="zh-Hans"]').textContent;
  viewer.querySelector('.tags').replaceWith(dish.querySelector('.tags').cloneNode(true));
  loadStory(dish.dataset.story);

  slides.replaceChildren();
  dots.replaceChildren();
  dots.hidden = photos.length < 2;
  for (const [i, photo] of photos.entries()) {
    const frame = document.createElement('div');
    frame.className = 'photo-frame';
    const image = photo.cloneNode();
    image.hidden = false;
    image.loading = 'eager';
    image.draggable = false;
    frame.append(image);
    slides.append(frame);
    if (photos.length > 1) {
      const dot = document.createElement('button');
      dot.setAttribute('aria-label', 'Show photo ' + (i + 1) + ' of ' + photos.length);
      dot.onclick = () => goToPhoto(i);
      dots.append(dot);
    }
  }

  // Keep the frame stable as photos slide, even when their proportions differ.
  const cover = slides.querySelector('img');
  function sizeGallery() {
    if (!cover.naturalWidth || !slides.contains(cover)) return;
    let ratio = cover.naturalWidth / cover.naturalHeight;
    if (cover.matches('.turn-left, .turn-right')) ratio = 1 / ratio;
    viewer.style.setProperty('--ratio', dish.dataset.galleryRatio || ratio);
  }
  viewer.style.removeProperty('--ratio');
  cover.onload = sizeGallery;
  sizeGallery();
  viewer.showModal();
  viewer.querySelector('.viewer-content').scrollTop = 0;
  slides.scrollTo({ left: 0, behavior: 'instant' });
  markPhoto(0);
}

for (const dish of dishes) {
  dish.querySelector('.photos a').setAttribute('aria-haspopup', 'dialog');
  dish.addEventListener('click', event => {
    if (event.target.closest('button') || event.metaKey || event.ctrlKey ||
        event.shiftKey || event.altKey) return;
    event.preventDefault();
    openDish(dish);
  });
}

slides.addEventListener('scroll', () => {
  if (!slides.clientWidth) return;
  const index = Math.round(slides.scrollLeft / slides.clientWidth);
  if (index !== current && slides.children[index]) markPhoto(index);
});

viewer.addEventListener('keydown', event => {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  goToPhoto(current + (event.key === 'ArrowRight' ? 1 : -1));
});

// Touch and trackpads use native scrolling. Also support dragging with a mouse.
let drag = null;
slides.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'mouse' || event.button !== 0 || dots.hidden) return;
  drag = { x: event.clientX, start: current };
  slides.setPointerCapture(event.pointerId);
  slides.classList.add('dragging');
});

slides.addEventListener('pointermove', event => {
  if (!drag) return;
  slides.scrollLeft = drag.start * slides.clientWidth + drag.x - event.clientX;
});

slides.addEventListener('lostpointercapture', () => {
  if (!drag) return;
  const delta = slides.scrollLeft - drag.start * slides.clientWidth;
  const step = Math.abs(delta) > slides.clientWidth * .15 ? Math.sign(delta) : 0;
  slides.classList.remove('dragging');
  goToPhoto(drag.start + step);
  drag = null;
});

for (const dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector('.close').onclick = () => dialog.close();
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
}

// Picks are local to this page and stay selected when the filters change.
const picks = new Set();
const picksButton = document.querySelector('#picks-button');
const picksDialog = document.querySelector('#picks');
const list = picksDialog.querySelector('ul');
const copy = document.querySelector('#copy');
const statusMessage = document.querySelector('#copy-status');

function toggleDish(dish) {
  const selected = !picks.has(dish);
  if (selected) picks.add(dish);
  else picks.delete(dish);
  const button = dish.querySelector('.pick');
  button.setAttribute('aria-pressed', selected);
  button.textContent = selected ? '✓' : '+';
  document.querySelector('#count').textContent = picks.size;
}

for (const dish of dishes) {
  const button = document.createElement('button');
  button.className = 'pick';
  button.textContent = '+';
  button.setAttribute('aria-pressed', 'false');
  button.setAttribute('aria-label', 'Pick ' + dishName(dish));
  button.onclick = () => toggleDish(dish);
  dish.querySelector('.details').append(button);
}

function showPicks() {
  list.replaceChildren();
  statusMessage.textContent = '';
  document.querySelector('#empty').hidden = picks.size > 0;
  copy.hidden = picks.size === 0;
  for (const dish of picks) {
    const row = document.createElement('li');
    const image = dish.querySelector('img').cloneNode();
    image.alt = '';
    const remove = document.createElement('button');
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', 'Remove ' + dishName(dish));
    remove.onclick = () => {
      const index = [...list.children].indexOf(row);
      toggleDish(dish);
      showPicks();
      const nextRow = list.children[index] || list.lastElementChild;
      (nextRow || picksDialog).querySelector('button').focus();
    };
    row.append(image, dishName(dish), remove);
    list.append(row);
  }
}

picksButton.hidden = false;
picksButton.onclick = () => {
  showPicks();
  picksDialog.showModal();
};

copy.onclick = async () => {
  const text = [...picks].map(dish =>
    dishName(dish) + ' · ' + dish.querySelector('[lang="zh-Hans"]').textContent
  ).join('\n');
  try {
    await navigator.clipboard.writeText(text);
    statusMessage.textContent = 'Copied to clipboard.';
  } catch {
    statusMessage.textContent = 'Select and copy the list below.\n\n' + text;
  }
};
