/**
 * ============================================================
 * CinéMaison V4
 * Script  : 39_MAIL_CHANGEMENTS_STATUT.js
 * Rôle    : Mail "Changements de statut" -- un film Inclus passe en VOD / Indispo /
 *           Abonnement complémentaire (affiche, titre, année, "Inclus -> ...").
 * Version : 1.2 (25/12/2026)
 * Dépendances : 00_CONFIG.js, 01_UTILS.js, 09_WEBHOOK.js (V2.35), 15_DIGEST_EMAIL.js
 * ============================================================
 *
 * Correctif V1.2 (25/12/2026) : "Bientôt disponible -> Inclus" est aussi signalé (partie "De nouveau
 * inclus"). Demandé par Ben.
 *
 * Correctif V1.1 (25/12/2026) : le mail signale aussi les retours vers Inclus (VOD, Indispo
 * ou Abonnement complémentaire -> Inclus), dans une partie à part "De nouveau inclus".
 * Demandé par Ben.
 *
 * Demandé par Ben (25/12/2026) : être prévenu quand un film qui était Inclus ne l'est
 * plus, sur toutes les plateformes contrôlées (Prime, Netflix, Disney+, Shadowz,
 * Paramount+), et aussi les retours vers Inclus (V1.1).
 *
 * Appelé juste après chaque contrôle (simulation) par 09_WEBHOOK.js, avec le détail
 * des changements de statut détectés. Les statuts ne sont écrits dans le Sheet qu'à la
 * validation du mail "prêts à appliquer" : ce mail dit donc "détecté".
 *
 * Anti-répétition : tant que Ben n'a pas validé, le contrôle suivant détecte les mêmes
 * changements. Chaque film n'est mailé qu'une fois pour un même changement (mémoire
 * dans les propriétés du script, nettoyée quand le changement disparaît).
 * Destinataires : service "AjoutAutoPrime" (comme les mails de contrôle).
 * ============================================================
 */

const CHANGEMENTS_STATUT_MEMOIRE_CLE_V1 = "CHANGEMENTS_STATUT_MAILES_V1";


/** Garde les changements "Inclus -> autre chose" (sortie) et "VOD / Indispo / Abonnement complémentaire / Bientôt disponible -> Inclus" (retour). */
function filtrerChangementsDepuisInclusV1_(details) {
  const DEPART_RETOUR = ["VOD", "Indispo", "Abonnement complémentaire", "Bientôt disponible"];
  return ((details && details.changementsStatut) || []).filter(function(f) {
    if (!f) return false;
    const avant = String(f.statutAvant || "").trim();
    const apres = String(f.statutApres || "").trim();
    if (!apres || avant === apres) return false;
    return avant === "Inclus" || (apres === "Inclus" && DEPART_RETOUR.indexOf(avant) !== -1);
  });
}


function envoyerMailChangementsStatutV1_(plateforme, details) {
  try {
    const memoire = lireMemoireChangementsStatutV1_();
    const cle = String(plateforme || "");
    const retenus = filtrerChangementsDepuisInclusV1_(details);
    const clesActuelles = retenus.map(function(f) { return f.id + "|" + f.statutApres; });

    const anciennes = memoire[cle] || [];
    const nouveaux = retenus.filter(function(f) {
      return anciennes.indexOf(f.id + "|" + f.statutApres) === -1;
    });

    memoire[cle] = clesActuelles; // oublie ceux qui ne sont plus détectés
    ecrireMemoireChangementsStatutV1_(memoire);

    if (nouveaux.length === 0) {
      journal_("CHANGEMENTS_STATUT", cle, "IGNORE", retenus.length === 0 ? "Aucun changement depuis Inclus" : "Déjà signalés");
      return false;
    }
    const destinataires = destinatairesPourService_("AjoutAutoPrime");
    if (!destinataires) {
      journal_("CHANGEMENTS_STATUT", cle, "IGNORE", "Aucun destinataire configuré");
      return false;
    }
    MailApp.sendEmail({
      to: destinataires,
      subject: "CinéMaison - V2 - " + cle + " : " + nouveaux.length + " changement(s) de statut",
      htmlBody: construireHtmlChangementsStatutV1_(cle, nouveaux)
    });
    journal_("CHANGEMENTS_STATUT", cle, "OK", "Films=" + nouveaux.length);
    return true;
  } catch (e) {
    // Un souci d'envoi ne doit jamais bloquer le contrôle lui-même.
    erreur_("CHANGEMENTS_STATUT", String(plateforme), String(e), e && e.stack ? e.stack : "");
    return false;
  }
}


function lireMemoireChangementsStatutV1_() {
  try {
    return JSON.parse(PropertiesService.getScriptProperties().getProperty(CHANGEMENTS_STATUT_MEMOIRE_CLE_V1) || "{}") || {};
  } catch (e) {
    return {};
  }
}


function ecrireMemoireChangementsStatutV1_(memoire) {
  PropertiesService.getScriptProperties().setProperty(CHANGEMENTS_STATUT_MEMOIRE_CLE_V1, JSON.stringify(memoire));
}


function construireHtmlChangementsStatutV1_(plateforme, films) {
  const e = escaperHtmlDigestV1_;
  const ligne = function(f) {
    const img = f.affiche
      ? '<img src="' + e(f.affiche) + '" width="60" style="border-radius:4px;display:block" alt="">'
      : "";
    const retour = String(f.statutApres || "").trim() === "Inclus";
    return '<tr><td style="padding:8px 12px 8px 0;vertical-align:top;width:64px">' + img + '</td>' +
      '<td style="padding:8px 0;vertical-align:middle">' +
      '<div style="font-family:Georgia,serif;font-size:17px;font-weight:bold;color:#1a1a1a">' + e(f.titre || f.id) +
      (f.annee ? ' <span style="font-weight:normal;color:#777">(' + e(f.annee) + ')</span>' : '') + '</div>' +
      '<div style="font-family:Arial,sans-serif;font-size:13px;color:#3A2E22;margin-top:4px">' +
      e(f.statutAvant) + ' &rarr; <b style="color:' + (retour ? '#2E9E62' : '#B5542A') + '">' + e(f.statutApres) + '</b></div></td></tr>';
  };
  const partie = function(titre, liste) {
    if (liste.length === 0) return "";
    return '<h3 style="font-family:Georgia,serif;font-size:15px;margin:14px 0 2px;color:#3A2E22">' + titre + ' (' + liste.length + ')</h3>' +
      '<table style="border-collapse:collapse">' + liste.map(ligne).join("") + '</table>';
  };
  const retours = films.filter(function(f) { return String(f.statutApres || "").trim() === "Inclus"; });
  const sorties = films.filter(function(f) { return String(f.statutApres || "").trim() !== "Inclus"; });
  return '<div style="background:#faf6ee;padding:20px;font-family:Georgia,serif">' +
    '<h2 style="margin:0 0 4px;color:#1a1a1a">Changements de statut</h2>' +
    '<div style="font-family:Arial,sans-serif;font-size:12px;color:#9A9182;margin-bottom:6px">' + e(plateforme) + ' &middot; détectés par le dernier contrôle</div>' +
    '<div style="height:3px;width:48px;background:#c9a24b;margin:0 0 4px"></div>' +
    partie("Ne sont plus inclus", sorties) +
    partie("De nouveau inclus", retours) +
    '<p style="font-family:Arial,sans-serif;font-size:11.5px;color:#9A9182;margin-top:14px">Le statut de la fiche change quand tu valides le mail « prêts à appliquer ».</p>' +
    '</div>';
}
