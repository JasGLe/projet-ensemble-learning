// Petites fonctions partagées par toutes les pages.
const cache = {};
export const charger = (nom) => (cache[nom] ??= fetch(`data/${nom}.json`).then((r) => {
  if (!r.ok) throw new Error(`data/${nom}.json : ${r.status}`);
  return r.json();
}).catch((e) => { delete cache[nom]; throw e; }));

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const nb = (x, d = 1) => (+x.toFixed(d) || 0).toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d }).replace("-", "−");
export const pct = (x, d = 1) => `${nb(x, d)} %`;
export const signe = (x, d = 1) => (x > 0 ? "+" : x < 0 ? "−" : "") + nb(Math.abs(x), d);
export const borner = (x, a, b) => Math.min(b, Math.max(a, x));
export const calme = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Groupe de boutons exclusifs. options : [[valeur, texte], …] */
export function choix(el, options, valeur, auChoix) {
  el.classList.add("choix");
  el.setAttribute("role", "group");
  el.innerHTML = options.map(([v, t]) => `<button type="button" data-v="${v}" aria-pressed="${v === valeur}">${t}</button>`).join("");
  el.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    $$("button", el).forEach((q) => q.setAttribute("aria-pressed", q === b));
    auChoix(b.dataset.v);
  };
}

// Infobulle unique : tout élément qui porte data-info l'affiche au survol et au focus.
const bulle = document.createElement("div");
bulle.className = "bulle";
bulle.hidden = true;
document.body.append(bulle);
export function infobulle(html, x, y) {
  bulle.hidden = !html;
  if (!html) return;
  bulle.innerHTML = html;
  const r = bulle.getBoundingClientRect();
  bulle.style.left = `${borner(x + 14, 8, innerWidth - r.width - 8)}px`;
  bulle.style.top = `${y + 18 + r.height > innerHeight ? y - r.height - 12 : y + 18}px`;
}
document.addEventListener("pointermove", (e) => {
  const c = e.target.closest?.("[data-info]");
  if (c) infobulle(c.dataset.info, e.clientX, e.clientY);
  else if (!e.target.closest?.("canvas")) infobulle(null);
});
document.addEventListener("focusin", (e) => {
  const c = e.target.closest?.("[data-info]");
  if (!c || !e.target.matches(":focus-visible")) return infobulle(null);
  const r = c.getBoundingClientRect();
  infobulle(c.dataset.info, r.left + r.width / 2, r.bottom - 10);
});

/** Canvas net sur écran Retina ; renvoie [contexte, largeur, hauteur]. */
export function toile(c) {
  const d = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
  if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
  const g = c.getContext("2d");
  g.setTransform(d, 0, 0, d, 0, 0);
  g.clearRect(0, 0, w, h);
  return [g, w, h];
}

// Redessine quand la taille change, sauf quand la page a été quittée (largeur nulle).
export const surTaille = (c, dessin) => new ResizeObserver(() => { if (c.clientWidth && c.clientHeight) dessin(); }).observe(c);
