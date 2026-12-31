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

/** Boucle d'animation : dessin(u) avec u de 0 à 1, sur « ms » millisecondes. Renvoie une fonction d'arrêt. */
export function animer(ms, dessin, fin = () => {}) {
  if (calme()) { dessin(1); fin(); return () => {}; }
  let id, t0 = null;
  const pas = (t) => { t0 ??= t; const u = Math.min(1, (t - t0) / ms); dessin(u); if (u < 1) id = requestAnimationFrame(pas); else fin(); };
  id = requestAnimationFrame(pas);
  return () => cancelAnimationFrame(id);
}
export const doux = (u) => 1 - (1 - u) ** 3;

/** Fait défiler un nombre jusqu'à sa nouvelle valeur. */
export function compter(el, vers, texte = (v) => nb(v, 0), ms = 700) {
  const de = el._val ?? 0;
  el._stop?.();
  el._val = vers;
  el._stop = de === vers ? (el.textContent = texte(vers), null) : animer(ms, (u) => { el.textContent = texte(u === 1 ? vers : de + (vers - de) * doux(u)); });
}

/** Lance une animation la première fois que l'élément entre dans l'écran. */
export function quandVisible(el, fn, seuil = 0.25) {
  const o = new IntersectionObserver((L) => { if (L.some((e) => e.isIntersecting)) { o.disconnect(); fn(); } }, { threshold: seuil });
  o.observe(el);
}

/** Petite histoire en étapes : titre, texte, points de progression, précédent et suivant. auChoix(i) anime la scène. */
export function histoire(el, etapes, auChoix, niveau = "h2") {
  let i = 0;
  el.classList.add("histoire");
  el.innerHTML = `<div class="recit" aria-live="polite"></div><div class="pas"><button type="button" class="bouton second" data-s="-1">Précédent</button><div class="points">${etapes.map((e, k) => `<button type="button" data-k="${k}" aria-label="Étape ${k + 1} sur ${etapes.length}"></button>`).join("")}</div><button type="button" class="bouton" data-s="1"></button></div>`;
  const [avant, apres] = $$("[data-s]", el), aller = (k) => {
    i = k;
    const e = etapes[i];
    $(".recit", el).innerHTML = `<div class="entre"><${niveau}>${e.titre}</${niveau}><p>${e.texte}</p></div>`;
    $$("[data-k]", el).forEach((b, q) => { b.classList.toggle("vu", q < i); b.setAttribute("aria-current", q === i ? "step" : "false"); });
    avant.style.visibility = i ? "visible" : "hidden";
    apres.textContent = i < etapes.length - 1 ? e.suite ?? "Suivant" : "Revoir";
    auChoix(i);
  };
  el.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.k) aller(+b.dataset.k);
    else if (b.dataset.s) aller((i + +b.dataset.s + etapes.length) % etapes.length);
  };
  aller(0);
  return aller;
}

/** Lien vers la page suivante, en bas de chaque page. */
export const suite = (page, titre, texte) => `<section class="bande nuit suite"><a href="#${page}"><span><b>${titre}</b><small>${texte}</small></span><svg viewBox="0 0 48 48" width="56" height="56" aria-hidden="true"><circle cx="24" cy="24" r="23" fill="#c22560"/><path d="M15 24h17M25 16l8 8-8 8" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></a></section>`;
