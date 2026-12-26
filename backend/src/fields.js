// Lecture prudente des champs envoyés par l'interface.
export const text = (v) => String(v ?? "").trim() || null;
// Note de 1 à 4, ou rien.
export const note = (v) => { const n = parseInt(v, 10); return n >= 1 && n <= 4 ? n : null; };
export const day = (v) => { const d = v ? new Date(v) : null; return d && !isNaN(d) ? d : null; };
// Ne garde que les champs présents dans la requête.
export const pick = (body, readers) => Object.fromEntries(Object.entries(readers).filter(([k]) => body?.[k] !== undefined).map(([k, read]) => [k, read(body[k])]));
