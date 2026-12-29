/**
 * ============================================================
 * CinéMaison V4
 * Script  : 41_NOTES_LETTERBOXD_LISTE.js
 * Rôle    : Outil à part -- donne l'année et la note Letterboxd d'une LISTE de titres
 *           (page Shadowz « VF », 223 films) SANS créer aucune fiche dans l'onglet Films.
 * Version : 1.3 (29/12/2026)
 * Dépendances : 00_CONFIG.js, 01_UTILS.js, 02_TMDB.js (clé TMDb), 03_LETTERBOXD.js (lecture Letterboxd)
 * ============================================================
 *
 * V1.3 (29/12/2026) : demandé par Ben -- colonne « Présent » (OUI/NON : le film est-il déjà dans l'onglet
 * Films ?), « Fiche existante » (FILMxxxx + plateforme), « Fiabilité », une case « Envoyer ? » et « Envoyé le ».
 * Nouvelles fonctions : actualiserPresenceNotesLetterboxdListeV1() (calcule ces colonnes ; aussi appelée à la fin
 * de calculerNotesLetterboxdListeV1) et envoyerCochesVersCineMaisonV1() (crée dans Films la fiche des lignes
 * cochées, plateforme « Shadowz », TMDbID + lien + note Letterboxd ; l'enrichissement habituel complète le reste
 * dans les 10 minutes). Un film déjà présent n'est jamais recréé ; les lignes « Douteux » / « Introuvable » n'ont
 * pas de case.
 *
 * V1.2 (29/12/2026) : le journal de v1.1 a montré HTTP 403 sur les liens de redirection /imdb/ et /tmdb/ de
 * Letterboxd (ils sont bloqués depuis Apps Script ET GitHub, voir scripts/resoudre-letterboxd.js). On n'utilise
 * donc plus aucune redirection : on devine directement l'adresse /film/titre/ (ou /film/titre-année/) à partir
 * des titres TMDb (anglais, original, français), comme la recherche automatique de 03_LETTERBOXD.js, et on
 * vérifie l'année de la page (à un an près) avant de retenir la note.
 *
 * V1.1 (29/12/2026) : premier passage = TMDb trouvé pour 209 films mais AUCUNE note Letterboxd (la page
 * Letterboxd répondait sans doute « refusé » aux appels en rafale, et l'outil l'avait noté comme « pas de
 * fiche »). Corrections : pause d'1 seconde entre deux films, le code de réponse de Letterboxd est lu et écrit
 * dans « Remarque » ; un refus (403/429/5xx) n'est plus marqué « fait » (ligne retentée au passage suivant) ;
 * arrêt après 3 refus d'affilée (Letterboxd bloque : réessayer plus tard) ;
 * nouvelle fonction relancerLignesSansLetterboxdListeV1() pour rejouer les lignes sans note.
 *
 * Demandé par Ben (29/12/2026) : « je voudrais avoir les notes de chacun et pouvoir ensuite
 * ajouter dans CinéMaison que ceux que je souhaite ». Aucune écriture dans Films, aucun mail.
 *
 * Mode d'emploi :
 *   1. Lancer UNE fois  preparerNotesLetterboxdListeV1()  : crée l'onglet NOTES_LETTERBOXD
 *      avec les 223 titres (ne touche à rien s'il existe déjà).
 *   2. Lancer  calculerNotesLetterboxdListeV1()  : traite les lignes pas encore faites, pendant
 *      environ 5 minutes, puis s'arrête. Le relancer jusqu'à ce que toutes les lignes soient faites
 *      (le journal dit combien il en reste). Les lignes déjà faites ne sont jamais refaites.
 *   3. Pour refaire une ligne : vider sa colonne « Fait le ».
 *
 * Méthode : TMDb (titre en français + durée donnée par Shadowz pour départager les homonymes)
 * -> identifiant IMDb/TMDb -> redirection officielle Letterboxd -> lecture de la note.
 * Colonne « Confiance » : SÛR / À VÉRIFIER / INTROUVABLE. Les courts métrages et les épisodes
 * « Masters of Horror » n'ont souvent pas de fiche : ils resteront INTROUVABLE ou À VÉRIFIER.
 */

const NOTES_LB_LISTE_ONGLET_V1 = "NOTES_LETTERBOXD";
const NOTES_LB_LISTE_ENTETES_V1 = [
  "Titre (Shadowz)", "Durée Shadowz (min)", "Titre trouvé", "Année", "Note Letterboxd",
  "Votes", "Lien Letterboxd", "Confiance", "TMDbID", "Remarque", "Fait le",
  "Présent dans CinéMaison", "Fiche existante", "Fiabilité", "Envoyer ?", "Envoyé le"
];
const NOTES_LB_LISTE_COL_V1 = { PRESENT: 12, EXISTANTE: 13, FIABILITE: 14, ENVOYER: 15, ENVOYE_LE: 16 };
// Films dont le premier passage a trouvé un autre film du même nom (contrôle du 29/12/2026) : pas de case.
const NOTES_LB_LISTE_DOUTEUX_V1 = [
  "Ghost in the Cell", "La Séparation", "Farce", "The Glass Hedgehog", "Mayday", "Junior", "Metamorphosis",
  "Wicked City", "Masters of Horror : Les Amants d'Outre-Tombe"
];
const NOTES_LB_LISTE_BUDGET_MS_V1 = 5 * 60 * 1000;

// Titre en français et durée en minutes, tels qu'affichés sur la page Shadowz « VF ».
const NOTES_LB_LISTE_TITRES_V1 = [
  ["3615 Code Père Noël", 92],
  ["Parents", 79],
  ["The Ugly Stepsister", 109],
  ["Scanners", 99],
  ["Scanners II : La Nouvelle Génération", 100],
  ["Scanners III : Puissance Maximum", 95],
  ["Chromosome 3", 88],
  ["Arnéo", 20],
  ["L'Orphelinat", 106],
  ["Pyewacket", 84],
  ["Saw V", 89],
  ["Saw II", 89],
  ["Saw", 99],
  ["Saw IV", 89],
  ["Ghost in the Cell", 106],
  ["Mag Mag", 113],
  ["Bury the Devil", 85],
  ["Affection", 89],
  ["The Devil's Candy", 79],
  ["Le Projet Blair Witch", 78],
  ["Abuela", 100],
  ["The Mist", 121],
  ["Halloween", 106],
  ["Détour Mortel", 81],
  ["Wolf Creek", 100],
  ["The Devil’s Rejects", 104],
  ["La Maison des 1000 Morts", 85],
  ["Gnomes", 6],
  ["Macabre", 20],
  ["[REC]", 80],
  ["Heretic", 107],
  ["The Collector", 90],
  ["The Collection", 82],
  ["Le Dernier Monde Cannibale", 93],
  ["2 Sœurs", 115],
  ["Camping Sauvage", 21],
  ["Last Night Stand", 10],
  ["Atom & Void", 9],
  ["Devil Story : Il Était une Fois le Diable", 76],
  ["Knock Knock", 99],
  ["Under the Skin", 108],
  ["The Gate", 83],
  ["Les Algues Maléfiques", 24],
  ["Puzzle", 2],
  ["Sinister 2", 93],
  ["Blood Diner", 84],
  ["May", 90],
  ["Terrifier", 85],
  ["Terrifier 3", 125],
  ["Verso", 25],
  ["L'Avion de l'Apocalypse", 91],
  ["Sweetness", 97],
  ["Amityville II : Le Possédé", 105],
  ["À leur Image", 33],
  ["Ginger Snaps", 104],
  ["Ginger Snaps : Résurrection", 90],
  ["Ginger Snaps : Aux Origines du Mal", 91],
  ["Solitaire", 89],
  ["Mommy Issues", 3],
  ["PTSD", 8],
  ["Le Dentiste", 89],
  ["Le Dentiste 2", 95],
  ["Open Water", 76],
  ["Relic", 90],
  ["The Killer Inside Me", 109],
  ["Juliette", 7],
  ["Late Night with the Devil", 92],
  ["La Mariée Sanglante", 102],
  ["Masters of Horror : Les Forces Obscures", 55],
  ["Masters of Horror : Une Famille Recomposée", 55],
  ["Masters of Horror : V Comme Vampire", 56],
  ["Masters of Horror : Un Son qui Déchire", 55],
  ["Masters of Horror : Piégée à l’Intérieur", 55],
  ["Masters of Horror : J'aurai leur Peau", 56],
  ["Masters of Horror : La Guerre des Sexes", 57],
  ["Masters of Horror : La Muse", 57],
  ["Masters of Horror : Mort Clinique", 55],
  ["Masters of Horror : Péchés de Jeunesse", 55],
  ["Masters of Horror : Le Chat Noir", 56],
  ["Masters of Horror : George le Cannibale", 55],
  ["Masters of Horror : Croisière Sans Retour", 57],
  ["Feast", 87],
  ["Masters of Horror : La Survivante", 49],
  ["Masters of Horror : Le Cauchemar de la Sorcière", 52],
  ["Masters of Horror : La Danse des Morts", 57],
  ["Masters of Horror : Jenifer", 56],
  ["Masters of Horror : Chocolat", 58],
  ["Masters of Horror : Vote ou Crève", 57],
  ["Masters of Horror : La Belle est la Bête", 55],
  ["Masters of Horror : La Fin Absolue du Monde", 56],
  ["Masters of Horror : La Cave", 53],
  ["Masters of Horror : Liaison Bestiale", 57],
  ["Masters of Horror : Serial Auto-Stoppeur", 56],
  ["Masters of Horror : Les Amants d'Outre-Tombe", 57],
  ["Masters of Horror : La Maison des Sévices", 61],
  ["Lui", 10],
  ["Becky", 90],
  ["Dans les Replis de la Chair", 92],
  ["Benny t'aime très Fort", 90],
  ["Hitcher", 94],
  ["Darkly Noon - Le Jour du Châtiment", 97],
  ["Le Retour des Morts-Vivants 3", 97],
  ["Réel", 4],
  ["The Reef", 88],
  ["Vampire Humaniste cherche Suicidaire Consentant", 91],
  ["Amelia's Children", 88],
  ["Green Room", 91],
  ["Les Chambres Rouges", 118],
  ["Mister Babadook", 90],
  ["Ring", 91],
  ["Dark Water", 101],
  ["Audition", 116],
  ["Good Boy", 73],
  ["Outside Noise", 8],
  ["Vampire, vous avez dit Vampire ?", 106],
  ["Contracted: Phase II", 79],
  ["Contracted", 84],
  ["Vampires en toute Intimité", 82],
  ["Dolores", 8],
  ["Fright Ride", 7],
  ["Piranha 3D", 89],
  ["Grave", 94],
  ["Grave Encounters", 93],
  ["When Evil Lurks", 100],
  ["Angle Mort", 7],
  ["Sabbat", 14],
  ["Prends Chair", 18],
  ["Vigilante", 3],
  ["Le Vampire et le Sang des Vierges", 84],
  ["Saint Maud", 84],
  ["La Séparation", 10],
  ["Channel X Cartoon Show", 3],
  ["Invocation", 3],
  ["The Invitation", 100],
  ["La Mort Caresse à Minuit", 102],
  ["What's Behind that Door?", 6],
  ["Au Prix de la Chair", 10],
  ["Audionomie", 18],
  ["Ada", 17],
  ["Nuisible", 14],
  ["Your Monster", 104],
  ["Holo", 16],
  ["Sinister", 105],
  ["Paranormal Activity", 85],
  ["The Innkeepers", 97],
  ["Paradise Lost", 90],
  ["Les Liens du Sang", 19],
  ["Chimera", 27],
  ["Le Sadique à la Tronçonneuse", 82],
  ["Savage Dawn", 103],
  ["Wicked City", 82],
  ["Demon City Shinjuku", 79],
  ["The House of the Devil", 91],
  ["Massacre à la Tronçonneuse", 83],
  ["Transylvanie", 15],
  ["The Absence of Eddy Table", 12],
  ["Les Dents du Bonheur", 25],
  ["Invisibles", 24],
  ["The Lovers", 13],
  ["Supervenus", 3],
  ["MRDRCHAIN", 10],
  ["Afterwork", 6],
  ["Farce", 11],
  ["Pas Bouger", 8],
  ["Mayday", 13],
  ["Crocs", 30],
  ["La Pursé", 9],
  ["Canard", 9],
  ["The Lamp", 92],
  ["Mange", 35],
  ["Creuse", 13],
  ["Uberlinks", 14],
  ["Mantra", 17],
  ["Souvenirs de la Lune", 25],
  ["Dibbuk", 34],
  ["Terrifier 2", 139],
  ["Spookies", 85],
  ["Spit'n'Split", 86],
  ["Écorchée", 15],
  ["Absence", 10],
  ["Dévore", 7],
  ["Influencer", 92],
  ["Friandise", 30],
  ["L'Enfer des Zombies", 91],
  ["What Keeps You Alive", 99],
  ["The Belgian Wave", 90],
  ["Malum", 93],
  ["Insidious", 103],
  ["Maniac", 88],
  ["Vigilante", 90],
  ["The Caller", 88],
  ["Phantasms of the Living", 6],
  ["The Glass Hedgehog", 9],
  ["Ghostland", 91],
  ["Ils Salivent", 20],
  ["Réveiller les Morts", 11],
  ["Panthéon Discount", 15],
  ["Ordalie", 14],
  ["Moonkup - Les Noces d'Hémophile", 26],
  ["Le Plan", 13],
  ["La Peur du Vide", 16],
  ["Junior", 22],
  ["Expire", 14],
  ["Faux-semblants", 116],
  ["Searching for Cherkaski", 83],
  ["Butchers", 89],
  ["Pulsion", 7],
  ["Totem", 73],
  ["Metamorphosis", 10],
  ["Sous le Cartilage des Côtes", 13],
  ["The Procedure", 4],
  ["The Mirror", 103],
  ["Cama-Cruso", 89],
  ["Le Mort-Vivant", 85],
  ["Et le Diable Rit avec Moi", 25],
  ["Night Shot", 91],
  ["Graines", 7],
  ["Féroce", 15],
  ["Dernière Porte au Sud", 14],
  ["Making oFF", 79],
  ["Comme tous les Matins", 18],
  ["La Planète Sauvage", 72],
  ["Frissons", 87]
];

function preparerNotesLetterboxdListeV1() {
  let sheet = getSheet_(NOTES_LB_LISTE_ONGLET_V1);
  if (sheet && sheet.getLastRow() > 1) {
    Logger.log("L'onglet " + NOTES_LB_LISTE_ONGLET_V1 + " contient déjà des lignes : rien n'est modifié.");
    return;
  }
  if (!sheet) sheet = getSpreadsheet_().insertSheet(NOTES_LB_LISTE_ONGLET_V1);
  sheet.getRange(1, 1, 1, NOTES_LB_LISTE_ENTETES_V1.length).setValues([NOTES_LB_LISTE_ENTETES_V1]).setFontWeight("bold");
  sheet.getRange(2, 1, NOTES_LB_LISTE_TITRES_V1.length, 2).setValues(NOTES_LB_LISTE_TITRES_V1);
  sheet.setFrozenRows(1);
  Logger.log(NOTES_LB_LISTE_TITRES_V1.length + " titres écrits dans l'onglet " + NOTES_LB_LISTE_ONGLET_V1 + ".");
}

function relancerLignesSansLetterboxdListeV1() {
  const sheet = getSheet_(NOTES_LB_LISTE_ONGLET_V1);
  if (!sheet || sheet.getLastRow() < 2) return;
  const nb = sheet.getLastRow() - 1;
  const vals = sheet.getRange(2, 1, nb, NOTES_LB_LISTE_ENTETES_V1.length).getValues();
  let n = 0;
  for (let i = 0; i < vals.length; i++) {
    const sansNote = !safeTrim_(vals[i][4]);
    const retentable = /Letterboxd/i.test(String(vals[i][9] || "")) || !safeTrim_(vals[i][9]);
    if (sansNote && retentable && safeTrim_(vals[i][2])) {
      sheet.getRange(i + 2, 11).setValue("");
      n++;
    }
  }
  Logger.log(n + " ligne(s) remises à faire. Lancer calculerNotesLetterboxdListeV1().");
}

function calculerNotesLetterboxdListeV1() {
  const debut = Date.now();
  let refusDAffilee = 0;
  const sheet = getSheet_(NOTES_LB_LISTE_ONGLET_V1);
  if (!sheet || sheet.getLastRow() < 2) {
    Logger.log("Onglet " + NOTES_LB_LISTE_ONGLET_V1 + " absent ou vide : lancer d'abord preparerNotesLetterboxdListeV1().");
    return;
  }
  const apiKey = lireConfig_("TMDbApiKey", "");
  if (!apiKey) {
    Logger.log("TMDbApiKey manquante dans CONFIG.");
    return;
  }
  const nb = sheet.getLastRow() - 1;
  const lignes = sheet.getRange(2, 1, nb, NOTES_LB_LISTE_ENTETES_V1.length).getValues();
  let faites = 0;
  let restantes = 0;
  for (let i = 0; i < lignes.length; i++) {
    if (safeTrim_(lignes[i][10])) continue;
    if (Date.now() - debut > NOTES_LB_LISTE_BUDGET_MS_V1) {
      restantes++;
      continue;
    }
    let res;
    try {
      res = noteLetterboxdPourTitreV1_(String(lignes[i][0] || ""), Number(lignes[i][1]) || 0, apiKey);
    } catch (e) {
      res = { titre: "", annee: "", note: "", votes: "", url: "", confiance: "ERREUR", tmdbId: "", remarque: String(e).slice(0, 200) };
    }
    refusDAffilee = res.confiance === "ERREUR" && /Letterboxd HTTP/.test(res.remarque) ? refusDAffilee + 1 : 0;
    const maintenant = Utilities.formatDate(new Date(), "Europe/Paris", "dd/MM/yyyy HH:mm");
    // Une erreur technique (réseau) n'est pas marquée « faite » : elle sera retentée au prochain passage.
    const fait = res.confiance === "ERREUR" ? "" : maintenant;
    sheet.getRange(i + 2, 3, 1, 9).setValues([[
      res.titre, res.annee, res.note, res.votes, res.url, res.confiance, res.tmdbId, res.remarque, fait
    ]]);
    if (fait) faites++; else restantes++;
    if (refusDAffilee >= 3) {
      Logger.log("Letterboxd refuse les appels (3 refus d'affilée) : arrêt. Réessayer dans une heure environ.");
      break;
    }
    Utilities.sleep(1000);
  }
  restantes = lignes.filter(function (l, k) { return !safeTrim_(sheet.getRange(k + 2, 11).getValue()); }).length;
  const msg = faites + " ligne(s) traitée(s), " + restantes + " restante(s)." +
    (restantes ? " Relancer calculerNotesLetterboxdListeV1() pour continuer." : " Terminé.");
  Logger.log(msg);
  try { getSpreadsheet_().toast(msg, "Notes Letterboxd", 8); } catch (e) { /* sans importance */ }
  actualiserPresenceNotesLetterboxdListeV1();
}

/** Lit l'onglet Films : index par TMDbID et par titre normalisé. */
function indexFilmsPourNotesLetterboxdV1_() {
  const films = getSheet_(SHEETS.FILMS);
  const vals = films.getDataRange().getValues();
  const h = getHeadersMapV4_(vals[0]);
  const parTmdb = {};
  const parTitre = {};
  for (let i = 1; i < vals.length; i++) {
    const id = safeTrim_(get_(vals[i], h, "ID"));
    if (!id) continue;
    const info = { id: id, plateforme: safeTrim_(get_(vals[i], h, "Plateforme")) };
    const tmdb = safeTrim_(get_(vals[i], h, "TMDbID")).replace(/\.0+$/, "");
    if (tmdb && !parTmdb[tmdb]) parTmdb[tmdb] = info;
    const t = normalizeText_(get_(vals[i], h, "Titre"));
    const an = Number(get_(vals[i], h, "Annee")) || 0;
    if (t) (parTitre[t] = parTitre[t] || []).push({ info: info, annee: an });
  }
  return { parTmdb: parTmdb, parTitre: parTitre };
}

function filmDejaPresentNotesLetterboxdV1_(idx, tmdbId, titres, annee) {
  const tm = safeTrim_(tmdbId).replace(/\.0+$/, "");
  if (tm && idx.parTmdb[tm]) return idx.parTmdb[tm];
  for (let k = 0; k < titres.length; k++) {
    const liste = idx.parTitre[normalizeText_(titres[k])] || [];
    for (let j = 0; j < liste.length; j++) {
      if (!annee || !liste[j].annee || Math.abs(liste[j].annee - Number(annee)) <= 1) return liste[j].info;
    }
  }
  return null;
}

function fiabiliteNotesLetterboxdV1_(ligne) {
  const conf = String(ligne[7] || "");
  const titre = String(ligne[0] || "");
  const rem = String(ligne[9] || "");
  if (conf === "INTROUVABLE" || conf === "ERREUR" || !safeTrim_(ligne[8])) return "Introuvable";
  if (NOTES_LB_LISTE_DOUTEUX_V1.indexOf(titre) !== -1 || /durée TMDb|titre de la page/.test(rem)) return "Douteux";
  return conf === "SÛR" ? "Fiable" : "Probable";
}

/**
 * Calcule « Présent dans CinéMaison » (OUI/NON), « Fiche existante », « Fiabilité » et pose une case
 * « Envoyer ? » sur les lignes absentes de Films dont la fiabilité est Fiable ou Probable.
 * Peut être relancée à volonté (ne touche ni aux cases déjà cochées ni à « Envoyé le »).
 */
function actualiserPresenceNotesLetterboxdListeV1() {
  const sheet = getSheet_(NOTES_LB_LISTE_ONGLET_V1);
  if (!sheet || sheet.getLastRow() < 2) return;
  const C = NOTES_LB_LISTE_COL_V1;
  const nb = sheet.getLastRow() - 1;
  sheet.getRange(1, 1, 1, NOTES_LB_LISTE_ENTETES_V1.length).setValues([NOTES_LB_LISTE_ENTETES_V1]).setFontWeight("bold");
  const lignes = sheet.getRange(2, 1, nb, NOTES_LB_LISTE_ENTETES_V1.length).getValues();
  const idx = indexFilmsPourNotesLetterboxdV1_();
  let aEnvoyer = 0;
  for (let i = 0; i < lignes.length; i++) {
    const l = lignes[i];
    if (!safeTrim_(l[10])) continue; // pas encore calculée
    const fiab = fiabiliteNotesLetterboxdV1_(l);
    const existe = filmDejaPresentNotesLetterboxdV1_(idx, l[8], [l[0], l[2]], l[3]);
    const deja = existe || safeTrim_(l[C.ENVOYE_LE - 1]);
    const r = i + 2;
    sheet.getRange(r, C.PRESENT).setValue(deja ? "OUI" : "NON");
    sheet.getRange(r, C.EXISTANTE).setValue(existe ? existe.id + " (" + existe.plateforme + ")" : "");
    sheet.getRange(r, C.FIABILITE).setValue(fiab);
    const cellule = sheet.getRange(r, C.ENVOYER);
    if (!deja && (fiab === "Fiable" || fiab === "Probable")) {
      if (!cellule.getDataValidation()) cellule.insertCheckboxes();
      aEnvoyer++;
    } else {
      cellule.clearDataValidations();
      cellule.setValue("");
    }
  }
  Logger.log("Présence mise à jour : " + aEnvoyer + " film(s) absent(s) de CinéMaison peuvent être cochés (colonne « Envoyer ? »).");
}

/**
 * Crée dans l'onglet Films la fiche de chaque ligne cochée (« Envoyer ? »), absente de Films.
 * Même ligne que l'ajout depuis l'app : titre de la plateforme, année, plateforme Shadowz, type Film,
 * TMDbID, lien et note Letterboxd. L'enrichissement habituel (toutes les 10 min) complète le reste.
 */
function envoyerCochesVersCineMaisonV1() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    Logger.log("Une autre opération écrit dans le Sheet : réessayer dans une minute.");
    return;
  }
  try {
    const sheet = getSheet_(NOTES_LB_LISTE_ONGLET_V1);
    if (!sheet || sheet.getLastRow() < 2) return;
    const C = NOTES_LB_LISTE_COL_V1;
    const nb = sheet.getLastRow() - 1;
    const lignes = sheet.getRange(2, 1, nb, NOTES_LB_LISTE_ENTETES_V1.length).getValues();
    const films = getSheet_(SHEETS.FILMS);
    const idx = indexFilmsPourNotesLetterboxdV1_();
    const entetes = films.getRange(1, 1, 1, films.getLastColumn()).getValues()[0];
    const h = getHeadersMapV4_(entetes);
    if (h.ID === undefined || h.Titre === undefined) throw new Error("Colonnes ID/Titre introuvables dans Films");
    // Prochain identifiant FILMxxxx : plus grand numéro existant + 1 (les anciens ID hexadécimaux sont ignorés).
    const idsExistants = films.getRange(2, h.ID + 1, Math.max(films.getLastRow() - 1, 1), 1).getValues();
    let maxId = 0;
    let derniereLigneId = 1;
    idsExistants.forEach(function (r, k) {
      const id = safeTrim_(r[0]);
      if (id) derniereLigneId = k + 2;
      const m = id.match(/^FILM(\d+)$/);
      if (m) maxId = Math.max(maxId, parseInt(m[1], 10));
    });
    let creees = 0;
    let ignorees = 0;
    for (let i = 0; i < lignes.length; i++) {
      const l = lignes[i];
      if (l[C.ENVOYER - 1] !== true || safeTrim_(l[C.ENVOYE_LE - 1])) continue;
      const r = i + 2;
      const fiab = fiabiliteNotesLetterboxdV1_(l);
      const existe = filmDejaPresentNotesLetterboxdV1_(idx, l[8], [l[0], l[2]], l[3]);
      if (existe || (fiab !== "Fiable" && fiab !== "Probable")) {
        sheet.getRange(r, C.ENVOYER).setValue(false);
        ignorees++;
        Logger.log("Ignoré : " + l[0] + (existe ? " (déjà présent : " + existe.id + ")" : " (fiabilité : " + fiab + ")"));
        continue;
      }
      maxId++;
      const nouvelId = "FILM" + String(maxId).padStart(4, "0");
      const ligne = new Array(entetes.length).fill("");
      const poser = function (nom, valeur) { if (h[nom] !== undefined && valeur !== "" && valeur != null) ligne[h[nom]] = valeur; };
      poser("ID", nouvelId);
      poser("Titre", cleanTitle_(l[0]));
      poser("Annee", Number(l[3]) || "");
      poser("Plateforme", "Shadowz");
      poser("Type", "Film");
      poser("TMDbID", String(l[8]).replace(/\.0+$/, ""));
      const note = safeTrim_(l[4]);
      if (/^letterboxd\.com|^https:\/\/letterboxd\.com\/film\//i.test(String(l[6] || ""))) poser("URLLetterboxd", String(l[6]));
      if (/^\d(\.\d+)?$/.test(note)) {
        poser("NoteLetterboxd", Number(note));
        if (safeTrim_(l[5])) poser("VotesLetterboxd", Number(String(l[5]).replace(/\D/g, "")) || "");
      }
      derniereLigneId++;
      films.getRange(derniereLigneId, 1, 1, entetes.length).setValues([ligne]);
      sheet.getRange(r, C.PRESENT).setValue("OUI");
      sheet.getRange(r, C.EXISTANTE).setValue(nouvelId + " (Shadowz)");
      sheet.getRange(r, C.ENVOYER).clearDataValidations().setValue("");
      sheet.getRange(r, C.ENVOYE_LE).setValue(Utilities.formatDate(new Date(), "Europe/Paris", "dd/MM/yyyy HH:mm"));
      creees++;
      const tmCree = String(l[8]).replace(/\.0+$/, "");
      if (tmCree) idx.parTmdb[tmCree] = { id: nouvelId, plateforme: "Shadowz" };
      Logger.log("Fiche créée : " + nouvelId + " — " + l[0]);
    }
    const msg = creees + " fiche(s) créée(s) dans Films" + (ignorees ? ", " + ignorees + " ignorée(s)" : "") +
      ". L'enrichissement (affiche, synopsis, casting...) se fait dans les 10 minutes.";
    Logger.log(msg);
    try { getSpreadsheet_().toast(msg, "Envoi vers CinéMaison", 8); } catch (e) { /* sans importance */ }
    actualiserPresenceNotesLetterboxdListeV1();
  } finally {
    lock.releaseLock();
  }
}

function noteLetterboxdPourTitreV1_(titre, dureeMin, apiKey) {
  const vide = { titre: "", annee: "", note: "", votes: "", url: "", confiance: "INTROUVABLE", tmdbId: "", remarque: "" };
  const titrePropre = cleanTitle_(titre);
  if (!titrePropre) return vide;

  // 1. TMDb : recherche par titre, puis détail (durée, IMDb) des meilleurs candidats.
  const rech = UrlFetchApp.fetch(
    "https://api.themoviedb.org/3/search/movie?api_key=" + encodeURIComponent(apiKey) +
    "&language=fr-FR&query=" + encodeURIComponent(titrePropre), { muteHttpExceptions: true });
  if (rech.getResponseCode() !== 200) {
    return { titre: "", annee: "", note: "", votes: "", url: "", confiance: "ERREUR", tmdbId: "", remarque: "TMDb HTTP " + rech.getResponseCode() };
  }
  const candidats = (JSON.parse(rech.getContentText()).results || []).slice(0, 5);
  if (!candidats.length) {
    vide.remarque = "Aucun résultat TMDb";
    return vide;
  }
  const details = UrlFetchApp.fetchAll(candidats.map(function (c) {
    return { url: "https://api.themoviedb.org/3/movie/" + c.id + "?api_key=" + encodeURIComponent(apiKey) + "&language=fr-FR", muteHttpExceptions: true };
  })).map(function (r, k) {
    if (r.getResponseCode() !== 200) return null;
    const d = JSON.parse(r.getContentText());
    d._rang = k;
    return d;
  }).filter(function (d) { return d; });

  const cible = normalizeText_(titrePropre);
  let meilleur = null;
  details.forEach(function (d) {
    let score = 0;
    const t1 = normalizeText_(d.title);
    const t2 = normalizeText_(d.original_title);
    if (t1 === cible || t2 === cible) score += 3;
    else if (t1.indexOf(cible) !== -1 || cible.indexOf(t1) !== -1) score += 1;
    const rt = Number(d.runtime) || 0;
    let ecart = null;
    if (dureeMin && rt) {
      ecart = Math.abs(rt - dureeMin);
      if (ecart <= 3) score += 3;
      else if (ecart <= 8) score += 2;
      else if (ecart <= 15) score += 1;
      else score -= 1;
    }
    score -= d._rang * 0.1; // à score égal, le premier résultat TMDb (le plus populaire) l'emporte
    if (!meilleur || score > meilleur.score) meilleur = { d: d, score: score, ecart: ecart, titreOk: (t1 === cible || t2 === cible) };
  });
  if (!meilleur || meilleur.score < 2) {
    vide.remarque = "Aucun film TMDb ne correspond assez (titre/durée)";
    return vide;
  }
  const d = meilleur.d;
  const anneeTmdb = String(d.release_date || "").slice(0, 4);
  const sortie = {
    titre: d.title || d.original_title || "",
    annee: anneeTmdb,
    note: "", votes: "", url: "", confiance: "À VÉRIFIER", tmdbId: d.id, remarque: ""
  };
  const remarques = [];

  // 2. Letterboxd : pas de redirection (bloquée) -- adresses /film/titre/ devinées, année vérifiée.
  let titreEn = "";
  try {
    const en = UrlFetchApp.fetch(
      "https://api.themoviedb.org/3/movie/" + d.id + "?api_key=" + encodeURIComponent(apiKey) + "&language=en-US",
      { muteHttpExceptions: true });
    if (en.getResponseCode() === 200) titreEn = JSON.parse(en.getContentText()).title || "";
  } catch (e) { /* le titre anglais est un plus, pas une obligation */ }
  const anneeNum = Number(anneeTmdb) || 0;
  const titresEssai = [];
  [titreEn, d.original_title, d.title, titrePropre].forEach(function (t) {
    t = cleanTitle_(t);
    if (t && titresEssai.indexOf(t) === -1) titresEssai.push(t);
  });
  const vusSlugs = {};
  const adresses = [];
  titresEssai.forEach(function (t) {
    const slug = slugLetterboxd_(t);
    if (!slug) return;
    const variantes = [slug];
    if (anneeNum) variantes.push(slug + "-" + anneeNum, slug + "-" + (anneeNum - 1), slug + "-" + (anneeNum + 1));
    variantes.forEach(function (v) {
      if (vusSlugs[v]) return;
      vusSlugs[v] = true;
      adresses.push({ titre: t, url: LETTERBOXD_BASE_V4 + "/film/" + v + "/" });
    });
  });
  let infos = null;
  let titreRetenu = "";
  let refus = "";
  for (let k = 0; k < adresses.length && k < 14; k++) {
    let page;
    try { page = lirePageLetterboxd_(adresses[k].url); } catch (e) { page = null; }
    Utilities.sleep(350);
    if (!page) continue;
    if (!page.pageValide) {
      const hs = page.httpStatus;
      if (hs === 403 || hs === 429 || hs >= 500) refus = "Letterboxd HTTP " + hs;
      continue;
    }
    // année de la page à un an près (sinon : un film du même nom, comme Halloween 1978 / 2018)
    if (anneeNum && page.anneePage && Math.abs(Number(page.anneePage) - anneeNum) > 1) continue;
    infos = page;
    titreRetenu = adresses[k].titre;
    break;
  }
  if (!infos) {
    if (refus) {
      sortie.confiance = "ERREUR";
      sortie.remarque = refus + " (sera retenté)";
    } else {
      sortie.remarque = "Film TMDb trouvé mais pas de fiche Letterboxd trouvée (" + adresses.length + " adresses essayées)";
    }
    return sortie;
  }
  sortie.url = infos.urlCanonique || "";
  sortie.note = infos.note || "PAS DE NOTE";
  sortie.votes = infos.votes || "";
  if (infos.anneePage) sortie.annee = infos.anneePage;
  if (!pageCorrespondAuFilmLetterboxd_(infos, titreRetenu, anneeNum) && !pageCorrespondAuFilmLetterboxd_(infos, d.title, anneeNum)) {
    remarques.push("titre de la page Letterboxd : " + (infos.titrePage || "?"));
  }

  // 3. Niveau de confiance.
  const dureeOk = meilleur.ecart !== null && meilleur.ecart <= 8;
  if (meilleur.titreOk && (dureeOk || !dureeMin) && !remarques.length) {
    sortie.confiance = "SÛR";
  } else {
    if (!meilleur.titreOk) remarques.push("titre TMDb différent");
    if (meilleur.ecart !== null && !dureeOk) remarques.push("durée TMDb " + (d.runtime || "?") + " min contre " + dureeMin + " min");
    if (meilleur.ecart === null && dureeMin) remarques.push("durée TMDb inconnue");
  }
  sortie.remarque = remarques.join(" ; ");
  return sortie;
}
