// Écarts d'interface de l'audit du 21/12/2026 que `verif:ui` ne voit pas : la feuille des scores demande des clés d'API pour s'ouvrir, le
// manifeste n'est pas une page et le bandeau d'erreur ne sort que sur une panne. Ces tests lisent la source.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const racine = new URL("../../", import.meta.url);
const lire = (f) => readFileSync(new URL(f, racine), "utf8");

test("le manifeste ne verrouille pas l'orientation", () => {
  assert.doesNotMatch(lire("vite.config.js"), /orientation:\s*'(portrait|landscape)/);
});

test("aucun bouton n'a une hauteur minimale écrite sous 48 px", () => {
  const fautifs = [];
  for (const f of readdirSync(new URL("src/components/", racine)).filter((n) => n.endsWith(".jsx"))) {
    for (const [balise] of lire(`src/components/${f}`).matchAll(/<button\b[\s\S]{0,400}?minHeight:\s*\d+/g)) {
      if (Number(balise.match(/(\d+)$/)[1]) < 48 && !balise.slice(1).includes("<")) fautifs.push(f);
    }
  }
  assert.deepEqual(fautifs, []);
});

test("le bandeau d'erreur est une alerte masquée par un vrai bouton", () => {
  const source = lire("src/main.jsx");
  assert.match(source, /setAttribute\("role", "alert"\)/);
  assert.match(source, /createElement\("button"\)/);
  assert.doesNotMatch(source, /div\.onclick/);
});
