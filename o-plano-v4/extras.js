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

/* Sumário da seção "O que você vai aprender": destaca uma etapa por vez */
(function () {
  const app = document.querySelector("[data-app]");
  if (!app) return;
  const items = [...app.querySelectorAll("[data-toc]")], nums = [...app.querySelectorAll("[data-toc-go]")], pager = app.querySelector("[data-toc-pager]");
  let cur = 0, timer = null, seen = false;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const set = (i) => {
    cur = (i + items.length) % items.length;
    items.forEach((el, k) => el.classList.toggle("is-on", k === cur));
    nums.forEach((el, k) => el.classList.toggle("is-on", k === cur));
    if (pager) pager.textContent = (cur + 1) + " / " + items.length;
  };
  const stop = () => { clearInterval(timer); timer = null; };
  const play = () => { if (reduce || timer || document.body.classList.contains("ed-on")) return; timer = setInterval(() => set(cur + 1), 2600); };
  items.forEach((el, k) => el.addEventListener("mouseenter", () => { stop(); set(k); }));
  nums.forEach((el, k) => el.addEventListener("click", () => { stop(); set(k); }));
  app.addEventListener("mouseleave", () => { if (seen) play(); });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([e]) => { if (e.isIntersecting) { seen = true; play(); } else stop(); }, { threshold: .35 }).observe(app);
  }
})();
