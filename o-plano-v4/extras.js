/* Palavra que alterna no bloco "Aqui você não só assiste." */
(function () {
  "use strict";
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  document.querySelectorAll("[data-rotator]").forEach((el) => {
    const words = el.dataset.rotator.split("|");
    const span = el.querySelector("span") || el;
    let i = 0;
    setInterval(() => {
      span.classList.add("is-out");
      setTimeout(() => { i = (i + 1) % words.length; span.textContent = words[i]; span.classList.remove("is-out"); }, 320);
    }, 2200);
  });
})();
