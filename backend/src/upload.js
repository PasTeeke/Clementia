import multer from "multer";
import fs from "fs";
import path from "path";

// Dossier de stockage des fichiers (documents, preuves).
// En conteneur : /app/uploads (volume Docker "uploads_data").
export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || "uploads");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    file.originalname = Buffer.from(file.originalname, "latin1").toString("utf8"); // multer lit les accents en latin1
    const ext = path.extname(file.originalname || "").slice(0, 12);
    const name = Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10) + ext;
    cb(null, name);
  },
});

// 20 Mo max par fichier
export const upload = multer({ storage, limits: { fileSize: 20 * 1024 * 1024 } });

/** Chemin absolu sûr d'un fichier stocké (refuse toute traversée). */
export function storedPath(filePath) {
  return path.join(UPLOAD_DIR, path.basename(filePath || ""));
}

/** Supprime un fichier stocké (silencieux si absent). */
export function removeStored(filePath) {
  if (!filePath) return;
  fs.unlink(storedPath(filePath), () => {});
}
