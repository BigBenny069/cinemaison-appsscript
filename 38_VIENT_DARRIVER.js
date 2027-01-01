/**
 * ============================================================
 * CinéMaison V4
 * Script  : 38_VIENT_DARRIVER.js
 * Rôle    : Mail du matin « Vient d'arriver » + colonne DateArrivee
 * Version : 1.2 (01/01/2027)
 * Dépendances : 00_CONFIG.js, 01_UTILS.js, 11_CONTROLE_PRIME_OFFICIEL.js (V1.14)
 * ============================================================
 *
 * Correctif V1.2 (01/01/2027) : ce matin aucun mail n'est parti alors que 5 films Prime
 * arrivaient (dont 1984). Le contrôle Prime avait arrondi « dans 6 h 22 min » à
 * 0 jour : la fiche portait la date de la VEILLE (31/12) et restait « Bientôt
 * disponible » (aucun contrôle passé depuis minuit). Le mail cherchait seulement
 * la date du jour. Il prend maintenant aussi les fiches « Bientôt disponible »
 * datées d'HIER, pas encore confirmées arrivées (ligne « DATE PRÉVUE HIER, à
 * confirmer »). Rien d'autre ne change : une fiche plus ancienne n'est pas reprise.
 *
 * Correctif V1.1 (24/12/2026) : le déclencheur de 8h appelait la fonction avec un
 * objet "événement" que le code prenait pour l'ordre "forcer l'envoi" -> mail
 * "Test : rien n'arrive aujourd'hui" envoyé tous les matins même sans film
 * (vu par Ben à 8h11). Le déclencheur appelle maintenant une fonction sans
 * paramètre ; seul testerMailVientDarriverV1() force l'envoi.
 *
 * Demandé par Ben (23/12/2026) : ne pas rater le jour J d'un film « Bientôt
 * disponible ». Deux morceaux :
 *   1. L'app affiche une rangée « Vient d'arriver » pendant 72 h (colonne
 *      DateArrivee, écrite par le contrôle Prime -- voir 11 V1.14).
 *   2. Ce fichier : un mail à 8h le jour J, avec les films qui arrivent
 *      aujourd'hui. Il n'a pas besoin du contrôle : il lit la date d'arrivée
 *      prévue (fiche « Bientôt disponible » dont la date = aujourd'hui) ou
 *      DateArrivee = aujourd'hui. Aucun mail s'il n'y a rien.
 *
 * MISE EN PLACE (une seule fois, depuis l'éditeur Apps Script) :
 *   1. ajouterColonneDateArriveeV1()           -- crée la colonne dans Films
 *   2. installerDeclencheurVientDarriverV1()   -- programme le mail de 8h
 * Test sans attendre : testerMailVientDarriverV1() (envoie même si vide, avec
 * la liste du jour -- ou un message « rien aujourd'hui »).
 *
 * Destinataires : les mêmes que le résumé quotidien (service « Digest »).
 * Réglage facultatif dans CONFIG : VientDarriverMailActif = NON pour couper.
 * ============================================================
 */

const VIENT_DARRIVER_HEURE_V1 = 8;


function ajouterColonneDateArriveeV1() {
  const films = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Films");
  if (!films) throw new Error("La feuille Films est introuvable.");
  const entetes = films.getRange(1, 1, 1, films.getLastColumn()).getValues()[0]
    .map(function(e) { return String(e || "").trim(); });
  if (entetes.indexOf("DateArrivee") !== -1) {
    Logger.log("DateArrivee existe déjà -- rien fait.");
    return;
  }
  const colonne = films.getLastColumn() + 1;
  films.getRange(1, colonne).setValue("DateArrivee").setFontWeight("bold");
  Logger.log("Colonne DateArrivee ajoutée (colonne " + colonne + ").");
}


function installerDeclencheurVientDarriverV1() {
  supprimerDeclencheurVientDarriverV1();
  ScriptApp.newTrigger("envoyerMailVientDarriverQuotidienV1")
    .timeBased().everyDays(1).atHour(VIENT_DARRIVER_HEURE_V1).create();
  Logger.log("Mail « Vient d'arriver » programmé vers " + VIENT_DARRIVER_HEURE_V1 + "h.");
}


function supprimerDeclencheurVientDarriverV1() {
  ScriptApp.getProjectTriggers().forEach(function(t) {
    if ((t.getHandlerFunction() === "envoyerMailVientDarriverV1" || t.getHandlerFunction() === "envoyerMailVientDarriverQuotidienV1")) ScriptApp.deleteTrigger(t);
  });
}


/** Films qui arrivent AUJOURD'HUI (liste de {titre, annee, plateforme, affiche}). */
function filmsArrivesAujourdHuiV1_() {
  const sheet = getSheet_(SHEETS.FILMS);
  if (!sheet) return [];
  const data = sheet.getDataRange().getValues();
  if (data.length < 2) return [];
  const h = headers_(data[0]);
  const fuseau = Session.getScriptTimeZone();
  const maintenant = new Date();
  const aujourdHui = Utilities.formatDate(maintenant, fuseau, "yyyy-MM-dd");
  // V1.2 : hier. On recule de 24 h depuis midi pour éviter tout souci d'heure d'été.
  const midi = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate(), 12, 0, 0);
  const hier = Utilities.formatDate(new Date(midi.getTime() - 24 * 3600 * 1000), fuseau, "yyyy-MM-dd");
  const liste = [];
  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    const titre = cleanTitle_(get_(row, h, "Titre"));
    if (!titre) continue;
    const statut = String(get_(row, h, "StatutAcces") || "").trim();
    if (statut === "Indispo") continue;
    const arrivee = normaliserDate_(get_(row, h, "DateArrivee"));
    const prevue = normaliserDate_(get_(row, h, "DateDisponibiliteAuto"));
    const arriveAujourdHui = (arrivee === aujourdHui) ||
      (statut === "Bientôt disponible" && prevue === aujourdHui);
    // V1.2 : date prévue hier, toujours « Bientôt disponible » = pas encore confirmé.
    const prevuHierNonConfirme = !arriveAujourdHui &&
      statut === "Bientôt disponible" && prevue === hier;
    if (!arriveAujourdHui && !prevuHierNonConfirme) continue;
    liste.push({
      hier: prevuHierNonConfirme,
      titre: titre,
      annee: get_(row, h, "Annee"),
      plateforme: get_(row, h, "Plateforme"),
      affiche: get_(row, h, "Affiche")
    });
  }
  return liste;
}


/** Appelée par le déclencheur de 8h : jamais d'envoi forcé. */
function envoyerMailVientDarriverQuotidienV1() {
  return envoyerMailVientDarriverV1(false);
}


function envoyerMailVientDarriverV1(forcer) {
  forcer = (forcer === true);
  try {
    if (!forcer && String(lireConfig_("VientDarriverMailActif", "OUI")).trim().toUpperCase() === "NON") {
      journal_("VIENT_DARRIVER", "ENVOI", "IGNORE", "VientDarriverMailActif = NON");
      return false;
    }
    const destinataires = destinatairesPourService_("Digest");
    if (!destinataires) {
      journal_("VIENT_DARRIVER", "ENVOI", "IGNORE", "Aucun destinataire configuré");
      return false;
    }
    const films = filmsArrivesAujourdHuiV1_();
    if (films.length === 0 && !forcer) {
      journal_("VIENT_DARRIVER", "ENVOI", "IGNORE", "Aucun film n'arrive aujourd'hui");
      return true;
    }
    MailApp.sendEmail({
      to: destinataires,
      subject: films.length === 0
        ? "CinéMaison - V2 - Test : rien n'arrive aujourd'hui"
        : "CinéMaison - V2 - " + films.length + " film(s) arrivent aujourd'hui",
      htmlBody: construireHtmlVientDarriverV1_(films)
    });
    journal_("VIENT_DARRIVER", "ENVOI", "OK", "Films=" + films.length);
    return true;
  } catch (e) {
    erreur_("VIENT_DARRIVER", "ENVOI", String(e), e && e.stack ? e.stack : "");
    try { envoyerMailErreurScript_(e, "envoyerMailVientDarriverV1"); } catch (m) { Logger.log(String(m)); }
    return false;
  }
}


function testerMailVientDarriverV1() {
  envoyerMailVientDarriverV1(true);
}


function construireHtmlVientDarriverV1_(films) {
  const e = escaperHtmlDigestV1_;
  const lignes = films.map(function(f) {
    const img = f.affiche
      ? '<img src="' + e(f.affiche) + '" width="60" style="border-radius:4px;display:block" alt="">'
      : "";
    return '<tr><td style="padding:8px 12px 8px 0;vertical-align:top;width:64px">' + img + '</td>' +
      '<td style="padding:8px 0;vertical-align:middle">' +
      '<div style="font-family:Georgia,serif;font-size:17px;font-weight:bold;color:#1a1a1a">' + e(f.titre) +
      (f.annee ? ' <span style="font-weight:normal;color:#777">(' + e(f.annee) + ')</span>' : '') + '</div>' +
      '<div style="font-family:Arial,sans-serif;font-size:12px;color:#34C77B;font-weight:bold;margin-top:3px">' +
      (f.hier ? 'DATE PRÉVUE HIER, À CONFIRMER' : 'DISPONIBLE AUJOURD\'HUI') + (f.plateforme ? ' · ' + e(f.plateforme) : '') + '</div></td></tr>';
  }).join("");
  return '<div style="background:#faf6ee;padding:20px;font-family:Georgia,serif">' +
    '<h2 style="margin:0 0 4px;color:#1a1a1a">Vient d\'arriver</h2>' +
    '<div style="height:3px;width:48px;background:#c9a24b;margin:0 0 12px"></div>' +
    (films.length === 0
      ? '<p style="font-family:Arial,sans-serif;color:#555">Aucun film n\'arrive aujourd\'hui (mail de test).</p>'
      : '<table style="border-collapse:collapse">' + lignes + '</table>') +
    '</div>';
}
