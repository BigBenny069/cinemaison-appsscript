/**
 * ============================================================
 * CinéMaison V4
 * Script : 07_MAILS.gs
 * Rôle   : Notifications email
 * Version: 4.1.7
 * Dépendances : 00_CONFIG.gs, 01_UTILS.gs
 * ============================================================
 *
 * Correctif V4.1.7 (25/10/2026) : la fermeture automatique des erreurs
 * d'enrichissement cherche maintenant la fiche par son titre dans toute la
 * feuille (le numéro de ligne de l'erreur devient faux quand des lignes sont
 * supprimées ; cas réel : "Lumière, l'aventure continue", ligne 1034, fiche
 * supprimée ensuite, la ligne 1034 contenant un autre film). Fiche supprimée
 * ou enrichie -> erreur refermée ; fiche présente mais non enrichie -> reste active.
 *
 * Correctif V4.1.6 (25/10/2026) :
 * - avant le mail "Erreurs encore actives", les erreurs d'enrichissement
 *   FILM_LIGNE_<n> déjà guéries sont refermées (fermerErreursEnrichissementGuerieesV1_ :
 *   ligne et titre concordants -- comparaison tolérante aux apostrophes,
 *   accents et majuscules -- et EtatEnrichissement "OK") ;
 * - nouvelles fonctions à lancer à la main : diagnostiquerErreursEnrichissementActivesV1
 *   (n'écrit rien) et fermerErreursEnrichissementGuerieesV1 ;
 * - nettoyage (22/10/2026) : retrait de 2 fonctions inutilisées
 *   (envoyerMailModificationsDisponibilite_, envoyerMailSyntheseJournal_).
 *
 * Correctif V4.1.5 (05/09/2026) :
 * - envoyerMailRapport_ accepte désormais un 3e paramètre "service"
 *   (ModifsCanal / AlerteTechnique / ErreursActives / SyntheseJournal
 *   / Digest), transmis à destinatairesPourService_ (00_CONFIG.gs) au
 *   lieu de l'ancien emailRapport_() unique. Chaque appelant précise
 *   son service ; envoyerMailErreurScript_ utilise directement
 *   "AlerteTechnique".
 *
 * Correctif V4.1.4 :
 * - tous les sujets de mail indiquent désormais "CinéMaison - V2 - ..."
 *   au lieu de "CinéMaison - ..." ;
 * - objectif : distinguer sans ambiguïté les mails de la V2 de ceux
 *   de l'ancienne V1 (AppSheet), qui utilise un canal séparé ;
 * - aucun changement de logique, uniquement les lignes de sujet.
 */


function envoyerMailErreurScript_(err, fonction) {
  try {
    const sujet = "CinéMaison - V2 - Erreur script : " + (fonction || "fonction inconnue");


    const corps =
      "Erreur dans : " + (fonction || "fonction inconnue") + "\n\n" +
      String(err) + "\n\n" +
      (err && err.stack ? err.stack : "");


    erreur_("MAILS", fonction || "", String(err), err && err.stack ? err.stack : "");


    MailApp.sendEmail({
      to: destinatairesPourService_("AlerteTechnique"),
      subject: sujet,
      body: corps
    });

  } catch (e) {
    Logger.log("Erreur lors de l'envoi du mail d'erreur : " + e);
  }
}


function envoyerMailRapport_(sujet, corps, service) {
  try {
    MailApp.sendEmail({
      to: destinatairesPourService_(service || "AlerteTechnique"),
      subject: sujet,
      body: corps
    });


    journal_("MAILS", "RAPPORT", "OK", sujet);
    resoudreErreur_("MAILS", "RAPPORT");


    return true;


  } catch (e) {
    erreur_("MAILS", "RAPPORT", String(e), e && e.stack ? e.stack : "");
    return false;
  }
}

/**
 * Referme les erreurs d'enrichissement "FILM_LIGNE_<n>" deja guerries.
 *
 * Contexte (23/10/2026) : une erreur ponctuelle (ex. ligne ajoutee depuis
 * l'app au moment exact ou le script travaillait) restait ACTIVE pour toujours
 * si la fiche etait ensuite enrichie par un autre chemin (relance immediate
 * depuis l'app) : le cycle periodique ne la retraitait plus, donc ne la
 * refermait jamais. Ici on la referme seulement si TOUT concorde :
 *  - la fiche (cherchee par son TITRE, car le numero de ligne peut avoir
 *    change si des lignes ont ete supprimees) est enrichie ("OK"), ou bien
 *    elle n'existe plus du tout (supprimee depuis). Voir
 *    verdictErreurEnrichissementV1_.
 * Ne touche a rien d'autre. Retourne le nombre d'erreurs refermees.
 */
function fermerErreursEnrichissementGuerieesV1_() {
  try {
    const feuilleErreurs = getSheet_(SHEETS.ERREURS);
    const feuilleFilms = getSheet_(SHEETS.FILMS);
    if (!feuilleErreurs || !feuilleFilms) return 0;

    const suivi = initialiserSuiviErreursV41_(feuilleErreurs);
    const erreurs = feuilleErreurs.getDataRange().getValues();
    const aVerifier = {};
    const webhookAVerifier = [];
    for (let i = 1; i < erreurs.length; i++) {
      const r = erreurs[i];
      if (String(r[suivi.h.Statut] || "").trim().toUpperCase() !== "ACTIVE") continue;
      if (String(r[suivi.h.Module] || "") !== "ENRICHISSEMENT") continue;
      const action = String(r[suivi.h.Action] || "");
      // 13/12/2026 -- erreur « Échec relance immédiate depuis l'app : FILMxxxx » (WEBHOOK_APP) :
      // si la fiche a été supprimée depuis, elle ne pourra jamais être retraitée donc
      // l'erreur restait ACTIVE à vie (FILM1507). On la referme quand l'ID n'existe plus.
      const messageErreur = String(r[suivi.h.Message] || "");
      const mId = action === "WEBHOOK_APP" ? messageErreur.match(/^Échec relance immédiate depuis l'app : (\S+)$/) : null;
      if (mId) { webhookAVerifier.push({ id: mId[1], message: messageErreur }); continue; }
      const m = action.match(/^FILM_LIGNE_(\d+)$/);
      if (!m) continue;
      const titreCite = String(r[suivi.h.Message] || "").match(/fiche "([^"]+)"/);
      aVerifier[action] = { ligne: Number(m[1]), titre: titreCite ? titreCite[1] : "" };
    }
    const actions = Object.keys(aVerifier);
    if (actions.length === 0 && webhookAVerifier.length === 0) return 0;

    const donnees = feuilleFilms.getDataRange().getValues();
    const h = headers_(donnees[0]);
    let refermees = 0;
    webhookAVerifier.forEach(function(w) {
      let existe = false;
      for (let i = 1; i < donnees.length; i++) {
        if (safeTrim_(get_(donnees[i], h, "ID")) === w.id) { existe = true; break; }
      }
      if (!existe) {
        refermees += resoudreErreur_("ENRICHISSEMENT", "WEBHOOK_APP", w.message);
        journal_("MAILS", "ERREUR_GUERIE_FERMEE", "OK", "WEBHOOK_APP | " + w.id + " | fiche supprimee depuis");
      }
    });
    actions.forEach(function(action) {
      const a = aVerifier[action];
      if (!a.titre) return;
      const verdict = verdictErreurEnrichissementV1_(donnees, h, a.titre);
      if (verdict.referme) {
        refermees += resoudreErreur_("ENRICHISSEMENT", action);
        journal_("MAILS", "ERREUR_GUERIE_FERMEE", "OK", action + " | " + a.titre + " | " + verdict.raison);
      }
    });
    return refermees;
  } catch (e) {
    Logger.log("fermerErreursEnrichissementGuerieesV1_ ignoree : " + e);
    return 0;
  }
}


/**
 * Decide si l'erreur d'une fiche peut etre refermee. Le numero de ligne de
 * l'erreur n'est plus fiable (des lignes peuvent etre supprimees/decalees
 * depuis), donc on cherche la fiche par son TITRE dans toute la feuille :
 *  - aucune fiche de ce titre : elle a ete supprimee depuis -> on referme ;
 *  - au moins une fiche de ce titre est enrichie ("OK") -> on referme ;
 *  - sinon (fiche presente mais pas enrichie) -> l'erreur reste active.
 */
function verdictErreurEnrichissementV1_(donnees, h, titreCite) {
  const cible = titreComparableErreurV1_(titreCite);
  let trouvees = 0;
  let enrichies = 0;
  for (let i = 1; i < donnees.length; i++) {
    if (titreComparableErreurV1_(get_(donnees[i], h, "Titre")) !== cible) continue;
    trouvees++;
    if (safeTrim_(get_(donnees[i], h, "EtatEnrichissement")).toUpperCase() === "OK") enrichies++;
  }
  if (trouvees === 0) return { referme: true, raison: "fiche supprimee depuis" };
  if (enrichies > 0) return { referme: true, raison: "fiche enrichie (OK)" };
  return { referme: false, raison: trouvees + " fiche(s) de ce titre mais aucune enrichie" };
}


/** Titre sans accents, casse, ponctuation ni type d'apostrophe (comparaison tolerante). */
function titreComparableErreurV1_(t) {
  return String(t || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}


/**
 * Lancable depuis l'editeur : referme maintenant les erreurs d'enrichissement
 * deja guerries (meme logique que celle appliquee avant le mail du matin).
 */
function fermerErreursEnrichissementGuerieesV1() {
  const n = fermerErreursEnrichissementGuerieesV1_();
  Logger.log("Erreurs d'enrichissement refermees : " + n);
}


/**
 * Lancable depuis l'editeur : n'ecrit RIEN. Pour chaque erreur d'enrichissement
 * FILM_LIGNE_<n> encore ACTIVE, affiche l'etat reel de la fiche concernee et
 * explique pourquoi elle serait (ou non) refermee.
 */
function diagnostiquerErreursEnrichissementActivesV1() {
  const feuilleErreurs = getSheet_(SHEETS.ERREURS);
  const feuilleFilms = getSheet_(SHEETS.FILMS);
  Logger.log("Feuille Films : " + feuilleFilms.getLastRow() + " ligne(s) utilisee(s), " +
    feuilleFilms.getMaxRows() + " ligne(s) dans la grille, " +
    feuilleFilms.getLastColumn() + " colonne(s) utilisee(s), " + feuilleFilms.getMaxColumns() + " dans la grille.");

  const suivi = initialiserSuiviErreursV41_(feuilleErreurs);
  const erreurs = feuilleErreurs.getDataRange().getValues();
  const donnees = feuilleFilms.getDataRange().getValues();
  const h = headers_(donnees[0]);
  let trouvees = 0;

  for (let i = 1; i < erreurs.length; i++) {
    const r = erreurs[i];
    if (String(r[suivi.h.Statut] || "").trim().toUpperCase() !== "ACTIVE") continue;
    if (String(r[suivi.h.Module] || "") !== "ENRICHISSEMENT") continue;
    const action = String(r[suivi.h.Action] || "");
    const m = action.match(/^FILM_LIGNE_(\d+)$/);
    if (!m) continue;
    trouvees++;
    const ligne = Number(m[1]);
    const titreCite = (String(r[suivi.h.Message] || "").match(/fiche "([^"]+)"/) || [])[1] || "";
    const row = donnees[ligne - 1];
    Logger.log("--- " + action + " | titre cite : " + titreCite);
    if (!row) { Logger.log("La ligne " + ligne + " n'existe pas dans Films."); continue; }
    const titreReel = String(get_(row, h, "Titre") || "");
    Logger.log("ID : " + get_(row, h, "ID") + " | titre reel : " + titreReel);
    Logger.log("EtatEnrichissement : " + get_(row, h, "EtatEnrichissement") +
      " | StatutEnrichissement : " + get_(row, h, "StatutEnrichissement") +
      " | TMDbID : " + get_(row, h, "TMDbID") +
      " | Tentatives : " + get_(row, h, "TentativesEnrichissement"));
    Logger.log("Message : " + get_(row, h, "MessageEnrichissement"));
    Logger.log("Affiche : " + (get_(row, h, "Affiche") ? "oui" : "NON") +
      " | Synopsis : " + (get_(row, h, "Synopsis") ? "oui" : "NON") +
      " | Casting : " + (get_(row, h, "Casting") ? "oui" : "NON"));
    const v = verdictErreurEnrichissementV1_(donnees, h, titreCite);
    Logger.log("Verdict : " + (v.referme ? "serait REFERMEE" : "resterait ACTIVE") + " (" + v.raison + ")");
  }
  if (trouvees === 0) Logger.log("Aucune erreur d'enrichissement FILM_LIGNE_ encore ACTIVE.");
}


/**
 * Envoie uniquement les lignes explicitement marquees ACTIVE.
 *
 * Important :
 * - aucune resolution n'est deduite de l'anciennete ;
 * - aucune ecriture n'est effectuee dans ERREURS ;
 * - une seule ligne, la plus recente, est gardee par CleErreur ;
 * - les statuts HISTORIQUE / RESOLUE / RESOLUE_AUTO sont exclus.
 */
function envoyerMailSyntheseErreurs_() {
  fermerErreursEnrichissementGuerieesV1_();
  const sheet = getSheet_(SHEETS.ERREURS);
  if (!sheet) return;


  const suivi = initialiserSuiviErreursV41_(sheet);
  const data = sheet.getDataRange().getValues();


  if (data.length <= 1) {
    journal_(
      "MAILS",
      "SYNTHESE_ERREURS",
      "AUCUNE_ERREUR_ACTIVE",
      "Feuille ERREURS sans donnee"
    );
    return;
  }


  const selection = selectionnerErreursActivesV412_(data, suivi.h);
  const actives = selection.actives;
  const limite = Math.max(1, getRegleNumber("ErreursMaxSynthese", 20));


  if (selection.sansCle > 0) {
    Logger.log(
      "AVERTISSEMENT MAILS V4.1.2 | " +
      selection.sansCle +
      " ligne(s) ACTIVE sans CleErreur, conservee(s) individuellement."
    );
  }


  if (selection.doublonsExclus > 0) {
    Logger.log(
      "MAILS V4.1.2 | " +
      selection.doublonsExclus +
      " doublon(s) ACTIVE exclu(s) de la synthese."
    );
  }


  if (actives.length === 0) {
    journal_(
      "MAILS",
      "SYNTHESE_ERREURS",
      "AUCUNE_ERREUR_ACTIVE",
      "Aucun mail envoye"
    );
    return;
  }


  const lignes = actives.slice(0, limite);
  let corps = "CinéMaison - Erreurs encore actives\n\n";
  corps +=
    "Cette synthese contient uniquement les erreurs marquees ACTIVE " +
    "au moment de l'envoi.\n";
  corps += "Erreurs actives uniques : " + actives.length + "\n\n";


  lignes.forEach(function(item) {
    const r = item.row;
    corps += "• " + formatDateErreurV412_(
      r[suivi.h.DerniereOccurrence] || r[suivi.h.Date]
    ) + " | " + r[suivi.h.Module] + " | " + r[suivi.h.Action] + "\n";
    corps += "  " + r[suivi.h.Message] + "\n";
    corps += "  Occurrences : " + Number(r[suivi.h.Occurrences] || 1) + "\n";
    if (r[suivi.h.Details]) corps += "  " + r[suivi.h.Details] + "\n";
    corps += "\n";
  });


  if (actives.length > lignes.length) {
    corps +=
      (actives.length - lignes.length) +
      " autre(s) erreur(s) active(s) non affichee(s).\n";
  }


  envoyerMailRapport_(
    "CinéMaison - V2 - " + actives.length + " erreur(s) active(s)",
    corps,
    "ErreursActives"
  );
}


/**
 * Fonction pure : filtre, deduplique et trie les erreurs ACTIVE.
 * Elle ne lit ni n'ecrit dans le classeur et n'envoie aucun mail.
 */
function selectionnerErreursActivesV412_(data, h) {
  const parCle = {};
  const sansCle = [];
  let lignesActives = 0;


  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    const statut = String(row[h.Statut] || "").trim().toUpperCase();
    if (statut !== "ACTIVE") continue;


    lignesActives++;


    const item = {
      row: row,
      ligne: i + 1,
      date: dateErreurV412_(
        row[h.DerniereOccurrence] || row[h.Date]
      )
    };
    const cle = String(row[h.CleErreur] || "").trim();


    if (!cle) {
      sansCle.push(item);
      continue;
    }


    const precedente = parCle[cle];
    if (
      !precedente ||
      dateTriErreurV412_(item.date) >= dateTriErreurV412_(precedente.date)
    ) {
      parCle[cle] = item;
    }
  }


  const actives = Object.keys(parCle).map(function(cle) {
    return parCle[cle];
  }).concat(sansCle);


  actives.sort(function(a, b) {
    return dateTriErreurV412_(b.date) - dateTriErreurV412_(a.date);
  });


  return {
    actives: actives,
    lignesActives: lignesActives,
    sansCle: sansCle.length,
    doublonsExclus: Math.max(0, lignesActives - actives.length)
  };
}


function dateTriErreurV412_(date) {
  return date ? date.getTime() : 0;
}


function dateErreurV412_(valeur) {
  if (valeur instanceof Date && !isNaN(valeur.getTime())) return valeur;
  if (!valeur) return null;


  const date = new Date(valeur);
  return isNaN(date.getTime()) ? null : date;
}


function formatDateErreurV412_(valeur) {
  const date = dateErreurV412_(valeur);
  if (!date) return "Date invalide";


  return Utilities.formatDate(
    date,
    Session.getScriptTimeZone(),
    "dd/MM/yyyy HH:mm"
  );
}


/**
 * Test sans service Apps Script :
 * aucun mail, aucune ecriture, aucun appel API.
 */
function testerFiltrageMailErreursV412() {
  const h = {
    Date: 0,
    Module: 1,
    Action: 2,
    Message: 3,
    Details: 4,
    CleErreur: 5,
    Statut: 6,
    PremiereOccurrence: 7,
    DerniereOccurrence: 8,
    Occurrences: 9,
    DateResolution: 10
  };


  const ancienne = new Date(2026, 0, 1, 8, 0, 0);
  const recente = new Date(2026, 0, 2, 8, 0, 0);
  const data = [
    Object.keys(h),
    [ancienne, "TMDB", "TEST", "Erreur A", "", "cle-a", "ACTIVE", ancienne, ancienne, 1, ""],
    [recente, "TMDB", "TEST", "Erreur A", "", "cle-a", "ACTIVE", ancienne, recente, 2, ""],
    [recente, "CANAL", "TEST", "Erreur B", "", "cle-b", "RESOLUE", recente, recente, 1, recente],
    [recente, "PRIME", "TEST", "Erreur C", "", "cle-c", "HISTORIQUE", recente, recente, 1, ""],
    [ancienne, "DISNEY", "TEST", "Erreur D", "", "cle-d", "ACTIVE", ancienne, ancienne, 1, ""]
  ];


  const resultat = selectionnerErreursActivesV412_(data, h);
  const modules = resultat.actives.map(function(item) {
    return String(item.row[h.Module] || "");
  });
  const ok =
    resultat.lignesActives === 3 &&
    resultat.actives.length === 2 &&
    resultat.doublonsExclus === 1 &&
    modules.indexOf("TMDB") !== -1 &&
    modules.indexOf("DISNEY") !== -1 &&
    modules.indexOf("CANAL") === -1 &&
    modules.indexOf("PRIME") === -1;


  Logger.log("===== TEST FILTRAGE MAIL ERREURS V4.1.2 =====");
  Logger.log(JSON.stringify({
    ok: ok,
    lignesActiveSimulees: resultat.lignesActives,
    erreursActivesUniquesRetenues: resultat.actives.length,
    doublonsActifsExclus: resultat.doublonsExclus,
    statutsNonActifsExclus: 2,
    ancienneErreurToujoursActiveConservee: modules.indexOf("DISNEY") !== -1,
    resolutionAutomatiqueParAnciennete: false,
    aucuneEcritureErreurs: true,
    aucunMailEnvoye: true,
    aucunAppelApi: true
  }, null, 2));
  Logger.log("===== FIN TEST FILTRAGE MAIL ERREURS =====");


  if (!ok) {
    throw new Error("Echec du test de filtrage V4.1.2.");
  }
}

function testMailV4() {
  envoyerMailRapport_(
    "CinéMaison - V2 - Test mail V4",
    "Test réussi : 07_MAILS.gs V4 est opérationnel.",
    "AlerteTechnique"
  );
}
function envoyerMailSyntheseErreurs() {
  return envoyerMailSyntheseErreurs_();
}
