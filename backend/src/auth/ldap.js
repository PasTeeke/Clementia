import { Client } from "ldapts";
import { env } from "../env.js";

// Échappe les caractères spéciaux d'un filtre LDAP (RFC 4515)
const escapeFilter = (s = "") =>
  String(s).replace(/[*()\\\0]/g, (c) => ({
    "*": "\\2a",
    "(": "\\28",
    ")": "\\29",
    "\\": "\\5c",
    "\0": "\\00",
  })[c]);

const first = (v) => (Array.isArray(v) ? v[0] : v);
const str = (v) => { const x = first(v); return x == null ? "" : String(x); };

function tlsOptions() {
  const opts = { rejectUnauthorized: env.LDAP_TLS_REJECT_UNAUTHORIZED };
  if (env.LDAP_CA) opts.ca = [env.LDAP_CA];
  return opts;
}

function newClient() {
  return new Client({
    url: env.LDAP_URL,
    tlsOptions: tlsOptions(),
    timeout: 8000,
    connectTimeout: 8000,
  });
}

/**
 * Authentifie un utilisateur via LDAPS (Active Directory ou LDAP générique) et
 * récupère son identité (prénom, nom, e-mail, description).
 * 1) bind du compte de service, 2) recherche (sAMAccountName / UPN / uid / mail),
 * 3) bind avec le DN de l'utilisateur + son mot de passe (= vérification).
 * @returns {Promise<{email:string, displayName:string, firstName:string, lastName:string, description:string, dn:string}>}
 */
export async function ldapAuthenticate(username, password) {
  const service = newClient();
  try {
    await service.bind(env.LDAP_BIND_DN, env.LDAP_BIND_PASSWORD);

    const filter = env.LDAP_USER_FILTER.replace(/\{username\}/g, escapeFilter(username));
    const { searchEntries } = await service.search(env.LDAP_BASE_DN, {
      scope: "sub",
      filter,
      attributes: [
        "dn", "cn", "givenName", "sn", "uid", "mail", "displayName",
        "description", "title", "userPrincipalName", "sAMAccountName",
      ],
    });
    if (!searchEntries.length) throw new Error("Utilisateur introuvable dans l'annuaire");

    const entry = searchEntries[0];
    const userDn = entry.dn;

    // Vérification du mot de passe : bind avec le DN trouvé
    const userClient = newClient();
    try {
      await userClient.bind(userDn, password);
    } catch {
      throw new Error("Identifiants invalides");
    } finally {
      await userClient.unbind().catch(() => {});
    }

    const email = str(entry.mail) || str(entry.userPrincipalName) || `${username}@${env.LDAP_DEFAULT_DOMAIN}`;
    const firstName = str(entry.givenName);
    const lastName = str(entry.sn);
    const displayName =
      str(entry.displayName) ||
      [firstName, lastName].filter(Boolean).join(" ") ||
      str(entry.cn) ||
      username;
    const description = str(entry.description) || str(entry.title);

    return { email, displayName, firstName, lastName, description, dn: userDn };
  } finally {
    await service.unbind().catch(() => {});
  }
}
