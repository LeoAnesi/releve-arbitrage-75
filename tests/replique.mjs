/*
 * Réplique minimale d'IHand, avec des personnes et des matchs fictifs.
 *   npm run replique                 puis, dans un autre terminal :
 *   IHAND_URL=http://127.0.0.1:4599 npm start        (identifiant : demo, mot de passe : demo)
 */
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

const deux = (n) => String(n).padStart(2, '0');
const jour = (decalage) => {
  const d = new Date();
  d.setDate(d.getDate() + decalage);

  return `${deux(d.getDate())}/${deux(d.getMonth() + 1)}/${d.getFullYear()}`;
};

/** Décalages en jours par rapport à aujourd'hui. */
export const MATCHS = [
  {
    id: 901,
    section: 'futures',
    fonction: 'arbitre',
    quand: [6, '14:00'],
    comp: 'U18M CHAMPIONNAT 92-75',
    eq: ['FUTUR HB', 'DEMAIN HB'],
    salle: 'POLIVEAU',
  },
  // Resté dans « passées » alors que le coup d'envoi est à venir.
  {
    id: 902,
    section: 'passées',
    fonction: 'arbitre',
    quand: [1, '10:00'],
    comp: 'U18M CHAMPIONNAT 92-75',
    eq: ['PAS ENCORE HB', 'JOUE HB'],
    salle: 'POLIVEAU',
  },
  {
    id: 903,
    section: 'passées',
    fonction: 'OTM',
    quand: [-2, '18:30'],
    comp: 'REGIONALE 1 FEMININE',
    eq: ['TABLE HB', 'MARQUE HB'],
    salle: 'POLIVEAU',
  },
  {
    id: 904,
    section: 'passées',
    fonction: 'arbitre',
    quand: [-3, '16:00'],
    comp: '+16 ANS MASCULINS - DIVISION 3 TERRITORIALE 92-75',
    eq: ['DEUXIEME HB', 'ENCHAINE & CO'],
    salle: 'GYMNASE POLIVEAU',
  },
  {
    id: 905,
    section: 'passées',
    fonction: 'arbitre',
    quand: [-3, '14:00'],
    comp: 'U18M CHAMPIONNAT 92-75',
    eq: ['PREMIER HB', 'SUIVANT HB'],
    salle: 'GYMNASE POLIVEAU',
  },
  {
    id: 906,
    section: 'passées',
    fonction: 'arbitre',
    quand: [-4, '11:00'],
    comp: '+16 ANS FEMININES - DIVISION 1 TERRITORIALE 92-75',
    eq: ['SANS LIEU HB', 'INCONNU HB'],
    salle: '',
  },
];

const lireCookie = (req) => /sid=(\w+)/.exec(req.headers.cookie ?? '')?.[1];

async function lireCorps(req) {
  let corps = '';
  for await (const c of req) corps += c;

  return corps;
}

function identifiantsValides(corps) {
  const f = new URLSearchParams(corps);

  return f.get('entered_login') === 'demo' && f.get('entered_password') === 'demo';
}

export function demarrer(port = 0) {
  const sessions = new Set();
  const vues = [];
  const page = (
    corps,
    connecte = true,
  ) => `<!doctype html><html><head><meta charset="utf-8"></head><body>
${connecte ? '<div>Connecté: Alix MODELE [1234567] -CLUB FICTIF</div>' : ''}${corps}</body></html>`;
  const fiche = (
    m,
  ) => `<div class="package package_${m.fonction === 'arbitre' ? 'arb' : 'otm'}"><h2>Fonction ${m.fonction}</h2>
<div class="match">Jour ${jour(m.quand[0])}<br>${m.quand[1]}</div><ul><li class="champ">${m.comp}<a href="https://exemple.invalid/f.pdf"><img></a></li>
<li class="eq"><div>${m.eq[0].replace('&', '&amp;')}</div><div>-</div><div>${m.eq[1].replace('&', '&amp;')}</div></li>
<li><div class="labelfonction">Arbitre</div><div class="moi">MODELE ALIX<div class="right"><a href="index.php?file=compte&page=frais_new&id=${m.id}&etat=Juge"><img></a></div></div></li></ul></div>`;
  const section = (s) => {
    const l = MATCHS.filter((m) => m.section === s);

    return `<div class="bandeau">Désignations ${s} <span>${l.length}</span></div><div class="match_table">${l.map(fiche).join('')}</div>`;
  };
  const serveur = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const p = url.searchParams;
    vues.push(url.search);
    const cookie = lireCookie(req);
    const corps = await lireCorps(req);
    const envoyer = (html, entetes = {}) =>
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', ...entetes }).end(html);
    if (req.method === 'POST' && identifiantsValides(corps)) {
      const sid = Math.random().toString(36).slice(2);
      sessions.add(sid);

      return envoyer(page('<p>Accueil</p>'), { 'set-cookie': `sid=${sid}; Path=/` });
    }
    if (!sessions.has(cookie)) {
      return envoyer(
        page(
          `<form id="formlogin" method="post" action="index.php">Identifiant: <input type="text" name="entered_login" id="entered_login">
Mot de passe: <input type="password" name="entered_password" id="entered_password"><input type="submit"></form>`,
          false,
        ),
      );
    }
    if (p.get('file') === 'matchs' && p.get('id')) {
      const m = MATCHS.find((x) => String(x.id) === p.get('id'));

      return envoyer(
        page(
          `<div>INFORMATION MATCH<br>Match : ${m.eq.join('-')}<br><br>Salle : ${m.salle}<br><br>75005 PARIS 5e</div>`,
        ),
      );
    }

    return envoyer(page(section('futures') + section('passées')));
  });

  return new Promise((r) =>
    serveur.listen(port, '127.0.0.1', () =>
      r({
        url: `http://127.0.0.1:${serveur.address().port}`,
        vues,
        expirer: () => sessions.clear(),
        fermer: () => serveur.close(),
      }),
    ),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(`Réplique d'IHand : ${(await demarrer(4599)).url}`);
}
