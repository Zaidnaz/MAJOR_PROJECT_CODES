const gallery = document.querySelector("[data-media-gallery]");
const photos = [...gallery.querySelectorAll("[data-gallery-photo]")];
const viewer = gallery.querySelector(".media-lightbox");
const image = viewer.querySelector(".media-lightbox-image");
const title = viewer.querySelector("#media-lightbox-title");
const position = viewer.querySelector("[data-gallery-position]");
let index = 0;
let previousOverflow = "";

function show(next) {
  index = (next + photos.length) % photos.length;
  const photo = photos[index];
  image.src = photo.href;
  image.alt = photo.querySelector("img").alt;
  title.textContent = photo.dataset.title;
  position.textContent = `${index + 1} / ${photos.length}`;
}

photos.forEach((photo, selected) => {
  photo.addEventListener("click", (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    show(selected);
    previousOverflow = document.body.style.overflow;
    viewer.showModal();
    document.body.style.overflow = "hidden";
  });
});
viewer
  .querySelector("[data-gallery-close]")
  .addEventListener("click", () => viewer.close());
viewer
  .querySelector("[data-gallery-previous]")
  .addEventListener("click", () => show(index - 1));
viewer
  .querySelector("[data-gallery-next]")
  .addEventListener("click", () => show(index + 1));
viewer.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    event.preventDefault();
    show(index + (event.key === "ArrowLeft" ? -1 : 1));
  }
});
viewer.addEventListener("click", (event) => {
  if (event.target === viewer) viewer.close();
});
viewer.addEventListener("close", () => {
  document.body.style.overflow = previousOverflow;
});
