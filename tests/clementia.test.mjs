import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { addMonths, computed, nextDue, readRecord, REGISTERS, score } from "../backend/src/registers.js";
import { maturity, rate } from "../backend/src/compliance.js";

const iso = (d) => d.toISOString().slice(0, 10);
const refused = (fn, text) => assert.throws(fn, (e) => e.status === 400 && e.publicMessage.includes(text));

test("registres : chaque lien vise un élément connu et chaque module existe", () => {
  const known = new Set([...Object.keys(REGISTERS), "asset", "risk", "control", "document", "action", "requirement"]);
  const seed = readFileSync(new URL("../backend/prisma/seed.js", import.meta.url), "utf8");
  const prefixes = Object.values(REGISTERS).map((d) => d.prefix);
  assert.equal(new Set(prefixes).size, prefixes.length);
  for (const d of Object.values(REGISTERS)) {
    assert.ok(seed.includes(`["${d.module}"`), d.module);
    for (const f of d.fields) if (f.type === "link") assert.ok(known.has(f.to), f.to);
  }
});

test("fiches : saisie vérifiée, délais légaux calculés", () => {
  refused(() => readRecord(REGISTERS.incident, { title: " " }), "titre");
  refused(() => readRecord(REGISTERS.incident, { title: "x", data: { severity: "Énorme" } }), "choix");
  refused(() => readRecord(REGISTERS.breach, { title: "x" }), "Connue le");
  assert.equal(iso(readRecord(REGISTERS.breach, { title: "x", data: { knownAt: "2026-02-27" } }).dueDate), "2026-03-02");
  assert.equal(iso(readRecord(REGISTERS.rights_request, { title: "x", data: { receivedAt: "2026-01-31" } }).dueDate), "2026-02-28");
  refused(() => readRecord(REGISTERS.exception, { title: "x", status: "Approuvée", dueDate: "2027-01-01" }), "Approuvée par");
  refused(() => readRecord(REGISTERS.exception, { title: "x", status: "Approuvée", data: { approvedBy: "RSSI" } }), "Fin de validité");
  // Une modification partielle garde le reste de la fiche.
  const kept = readRecord(REGISTERS.incident, { status: "Clos" }, { status: "Ouvert", data: { impact: "arrêt" } });
  assert.deepEqual(kept, { data: { impact: "arrêt" }, status: "Clos" });
  assert.equal("inconnu" in readRecord(REGISTERS.incident, { title: "x", data: { inconnu: 1 } }).data, false);
});

test("calculs : échéances, questionnaire, EBIOS, conformité", () => {
  assert.equal(iso(addMonths("2024-01-31", 1)), "2024-02-29");
  assert.equal(iso(nextDue("2026-12-28", "Chaque semaine")), "2027-01-04");
  assert.equal(score({ 0: "Oui", 1: "Partiel", 2: "Non", 3: "Sans objet" }), 50);
  assert.equal(score({}), null);
  assert.equal(computed(REGISTERS.stakeholder, { dependency: "4", penetration: "3", maturity: "2", trust: "2" }).level, 3);
  assert.equal(computed(REGISTERS.stakeholder, { dependency: "4" }).level, null);
  assert.equal(rate([{ status: "Conforme" }, { status: "Partiellement conforme" }, { status: "Non évalué" }, { status: "Non applicable" }]), 50);
  assert.equal(rate([]), null);
  assert.equal(maturity([{ maturity: 0 }, { maturity: 3 }, { maturity: null }]), 1.5);
});

test("bibliothèque : chaque exigence et chaque mesure a un thème connu, sans code en double", () => {
  const read = (n) => JSON.parse(readFileSync(new URL(`../backend/src/library/${n}.json`, import.meta.url), "utf8"));
  const { themes, controls } = read("catalog");
  for (const c of controls) assert.ok(themes[c.theme], c.name);
  for (const [key, f] of Object.entries(read("frameworks"))) {
    assert.equal(new Set(f.requirements.map((r) => r[0])).size, f.requirements.length, key);
    for (const [code, title, , theme] of f.requirements) assert.ok(code && title && themes[theme], `${key} ${code}`);
  }
});
