export const ASSESS = ["Non évalué", "Conforme", "Partiellement conforme", "Non conforme", "Non applicable"];

// Taux de conformité : (conformes + 0,5 × partielles) / (total − non applicables)
export function rate(items) {
  const count = (s) => items.filter((i) => i.status === s).length, total = items.length - count("Non applicable");
  return total > 0 ? Math.round((100 * (count("Conforme") + 0.5 * count("Partiellement conforme"))) / total) : null;
}
// Moyenne des notes de maturité saisies, de 0 à 5
export function maturity(items) {
  const v = items.map((i) => i.maturity).filter((n) => n != null);
  return v.length ? Math.round((10 * v.reduce((a, b) => a + b, 0)) / v.length) / 10 : null;
}
