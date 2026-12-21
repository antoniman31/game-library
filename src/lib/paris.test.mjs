import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { jourParis, decalerJour, instantParis, dateParis, heureParis } from './paris.js';

const iso = (ms) => new Date(ms).toISOString();

test('le jour est celui de Paris, pas celui d\'UTC', () => {
  assert.equal(jourParis(new Date('2026-12-20T23:30:00Z')), '2026-12-21', 'hiver, 0 h 30 à Paris');
  assert.equal(jourParis(new Date('2027-07-13T22:30:00Z')), '2027-07-14', 'été, 0 h 30 à Paris');
});

test('changements d\'heure : 28/03/2027 (23 h) et 31/10/2027 (25 h)', () => {
  assert.equal(iso(instantParis('2027-03-28', 0)), '2027-03-27T23:00:00.000Z');
  assert.equal(iso(instantParis('2027-03-28', 10)), '2027-03-28T08:00:00.000Z');
  assert.equal(iso(instantParis('2027-10-31', 0)), '2027-10-30T22:00:00.000Z');
  assert.equal(iso(instantParis('2027-10-31', 10)), '2027-10-31T09:00:00.000Z');
  assert.equal(jourParis(new Date(instantParis('2027-03-29', 0) - 1)), '2027-03-28');
  assert.equal(jourParis(new Date(instantParis('2027-11-01', 0) - 1)), '2027-10-31');
  assert.equal(decalerJour('2027-03-27', 1), '2027-03-28');
  assert.equal(decalerJour('2027-10-31', 1), '2027-11-01');
});

test('l\'affichage suit Paris, et un jour civil garde son jour', () => {
  assert.equal(dateParis('2026-12-20T23:30:00Z'), '21/12/2026');
  assert.equal(dateParis('2026-11-03'), '03/11/2026');
  assert.equal(heureParis('2027-07-14T10:05:00Z'), '12:05');
});

// Garde : une date affichée ou un « aujourd'hui » pris hors de ce module suivrait le fuseau de l'appareil (ou UTC).
test('aucun fichier de src ne formate une date hors de paris.js', () => {
  const racine = new URL('../', import.meta.url);
  const fautifs = readdirSync(racine, { recursive: true })
    .filter((f) => /\.jsx?$/.test(f) && !f.endsWith('paris.js'))
    .filter((f) => /toLocale(Date|Time)String\(|Date\([^()]*\)\.toLocaleString\(|new Date\(\)\.toISOString\(\)\.slice/.test(readFileSync(new URL(f, racine), 'utf8')));
  assert.deepEqual(fautifs, []);
});
