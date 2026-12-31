import { $, $$ } from "./outils.js";
import accueil from "./accueil.js";
import apprendre from "./apprendre.js";
import resultats from "./resultats.js";
import explications from "./explications.js";
import patient from "./patient.js";

const PAGES = { accueil, apprendre, resultats, explications, patient };
const page = $("#page");
let tour = 0;

async function afficher(focus) {
  const nom = PAGES[location.hash.slice(1)] ? location.hash.slice(1) : "accueil", moi = ++tour;
  $$("nav a").forEach((a) => (a.hash === `#${nom}` ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  const el = document.createElement("div");
  el.className = "page";
  el.innerHTML = `<p class="attente">Chargement des résultats…</p>`;
  page.replaceChildren(el);
  scrollTo(0, 0);
  if (focus) page.focus({ preventScroll: true });
  try {
    await PAGES[nom](el);
  } catch (e) {
    console.error(e);
    if (moi === tour) el.innerHTML = `<p class="attente">Les données de cette page n'ont pas pu être chargées. Rechargez la page. En local, lancez l'application avec un serveur (voir le README), pas en ouvrant le fichier.</p>`;
  }
}
addEventListener("hashchange", () => afficher(true));
afficher(false);
