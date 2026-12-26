import { prisma } from "./db.js";

export async function getSetting(key, def = null) {
  const s = await prisma.setting.findUnique({ where: { key } });
  return s ? s.value : def;
}

export async function setSetting(key, value) {
  return prisma.setting.upsert({
    where: { key },
    update: { value: String(value) },
    create: { key, value: String(value) },
  });
}

export async function getSettings(keys) {
  const rows = await prisma.setting.findMany({ where: { key: { in: keys } } });
  const out = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}
