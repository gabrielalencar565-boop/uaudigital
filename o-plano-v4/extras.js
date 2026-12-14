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

/* Botões magnéticos: puxam levemente na direção do mouse e o brilho segue o cursor (só com mouse) */
(function () {
  "use strict";
  if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  document.querySelectorAll(".btn").forEach((b) => {
    b.addEventListener("mousemove", (e) => {
      if (document.body.classList.contains("ed-on")) return;
      const r = b.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      b.style.setProperty("--mx", x + "px"); b.style.setProperty("--my", y + "px");
      b.style.transform = "translate(" + ((x - r.width / 2) * 0.12) + "px, " + ((y - r.height / 2) * 0.3) + "px)";
    });
    b.addEventListener("mouseleave", () => { b.style.transform = ""; b.style.removeProperty("--mx"); b.style.removeProperty("--my"); });
  });
})();

