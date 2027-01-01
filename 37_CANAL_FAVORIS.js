/**
 * 37_CANAL_FAVORIS.js -- V1.2 (01/01/2027)
 *
 * V1.2 (01/01/2027) : fonction de diagnostic en lecture seule
 * diagnostiquerListeCompleteCanalV1 -- interroge la route /canal/playlist du
 * Worker (liste des favoris lue auprès de Canal+, page par page) pour savoir
 * si elle contient plus de films que l'écran « Ma Liste » (330 lus au
 * défilement le 01/01/2027, alors que 33 favoris n'y apparaissaient pas).
 *
 * V1.1 (01/01/2027) -- voir ci-dessous.
 *
 * V1.1 (01/01/2027) : nouvelle liste "indisponibles" envoyée par canal.js V1.5.
 * Constat du 01/01/2027 : 3 films (Sabrina, Vendredi 13 ch.6, 48 heures de
 * plus) avaient quitté Canal+ mais leur page restait en ligne, avec un bouton
 * « Contenu indisponible » à la place de « Lecture » (l'étoile, elle, restait
 * « Ajouté »). Ni le contrôle des dates ni la vérification de l'étoile ne le
 * voyaient. Le mail a donc une section dédiée, en simple information : rien
 * n'est supprimé ni modifié dans le Sheet. Ajout aussi d'une fonction de
 * diagnostic en lecture seule (diagnostiquerContenuIndisponibleCanalV1).
 *
 * V1.0 (25/11/2026)
 *
 * Mail "CANAL+ · FAVORIS" : synthèse envoyée par canal.js (option --favoris,
 * lancée aussi à la fin du contrôle normal). canal.js ouvre la page Canal+ de
 * chaque fiche non vue dans Ma Liste, avec le compte de Ben, et lit l'étoile
 * "Playlist". Les fiches dont l'étoile est vide ne sont plus dans ses favoris
 * Canal+ (souvent : film vu, donc retiré des favoris).
 *
 * Le mail propose, pour chacune, deux boutons existants (aucune nouvelle
 * route côté Vercel) :
 *   - "Retirer de CinéMaison"  -> api/confirm?page=remove (avec avis sur le film)
 *   - "Conserver"              -> api/confirm?page=horsListeCanal : écrit "oui"
 *     dans HorsListeCanal ; la fiche reste suivie (dates) et n'est plus
 *     proposée par ce mail ni signalée "absente de Ma Liste".
 *
 * PUREMENT INFORMATIF : rien n'est écrit dans le Sheet ici. Les écritures
 * n'ont lieu que sur clic humain dans le mail.
 *
 * Appelé par doPost (09_WEBHOOK.js) :
 *   { secret, action: "alerteFavorisCanal",
 *     fiches: [{id, titre}, ...],        // étoile vide (PAS_DANS_FAVORIS)
 *     introuvables: [{id, titre}, ...],  // page Canal+ en 404
 *     indetermines: [{id, titre}, ...],  // étoile illisible
 *     indisponibles: [{id, titre}, ...], // page en ligne mais « Contenu indisponible » (V1.1)
 *     testees: 28 }
 */

const CANAL_FAVORIS_MAX_FICHES_V1 = 500;

function echapperHtmlCanalFavorisV1_(texte) {
  return String(texte || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function listeIdTitreCanalFavorisV1_(brut) {
  return (Array.isArray(brut) ? brut : []).slice(0, CANAL_FAVORIS_MAX_FICHES_V1).map(function (f) {
    return { id: String((f && f.id) || "").trim(), titre: String((f && f.titre) || "").trim() };
  }).filter(function (f) { return f.id; });
}

/**
 * Relit les fiches dans le Sheet (affiche, date de fin, HorsListeCanal) --
 * les données du mail viennent du Sheet, pas du collecteur, sauf l'ID.
 * Retourne { id -> { titre, affiche, dateFinFr, horsListe } }.
 */
function lireFichesCanalFavorisV1_(ids) {
  const films = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Films");
  if (!films) throw new Error("Onglet Films introuvable");
  const donnees = films.getDataRange().getValues();
  const h = indexEntetesStreamingV1_(donnees[0]);
  if (h.ID === undefined || h.Titre === undefined) throw new Error("Colonnes ID/Titre manquantes dans Films");
  const voulus = {};
  ids.forEach(function (id) { voulus[id] = true; });

  const resultat = {};
  for (let i = 1; i < donnees.length; i++) {
    const ligne = donnees[i];
    const id = String(ligne[h.ID] || "").trim();
    if (!id || !voulus[id]) continue;
    const date = h.DateDisponibiliteAuto !== undefined ? lireDateCanalEcartsV1_(ligne[h.DateDisponibiliteAuto]) : null;
    const valeurHors = h.HorsListeCanal !== undefined ? String(ligne[h.HorsListeCanal] || "").trim().toLowerCase() : "";
    resultat[id] = {
      titre: String(ligne[h.Titre] || "").trim(),
      affiche: h.Affiche !== undefined ? String(ligne[h.Affiche] || "") : "",
      dateFinFr: date ? date.fr : "",
      horsListe: ["oui", "o", "x", "1", "true", "vrai", "yes"].indexOf(valeurHors) !== -1,
    };
  }
  return resultat;
}

function construireHtmlCanalFavorisV1_(aProposer, introuvables, indetermines, testees, dejaGardees, indisponibles) {
  indisponibles = indisponibles || [];
  const motDePasse = String(lireConfig_("AddFilmPassword", ""));
  const baseUrl = "https://cinemaison-v2.vercel.app";
  const esc = echapperHtmlCanalFavorisV1_;

  function ligneFiche(f) {
    const vignette = f.affiche
      ? '<img src="' + esc(f.affiche) + '" width="50" height="75" style="border-radius:4px;display:block" alt="">'
      : '<div style="width:50px;height:75px;border-radius:4px;background:#E3D9C4"></div>';
    const liens = motDePasse
      ? '<a href="' + baseUrl + "/api/confirm?page=remove&id=" + encodeURIComponent(f.id) +
        "&titre=" + encodeURIComponent(f.titre) + "&pw=" + encodeURIComponent(motDePasse) +
        '" style="color:#B5622B;font-weight:bold">Retirer de CinéMaison</a>' +
        ' &nbsp;|&nbsp; <a href="' + baseUrl + "/api/confirm?page=horsListeCanal&id=" + encodeURIComponent(f.id) +
        "&titre=" + encodeURIComponent(f.titre) + "&pw=" + encodeURIComponent(motDePasse) +
        '" style="color:#2B4256;font-weight:bold">Conserver dans CinéMaison</a>'
      : '<span style="color:#9A9182">(AddFilmPassword absent de CONFIG : liens indisponibles)</span>';
    return '<tr>' +
      '<td width="62" valign="top" style="padding:8px 12px 8px 0;border-bottom:1px solid #EFE7D6">' + vignette + '</td>' +
      '<td valign="top" style="padding:8px 0;border-bottom:1px solid #EFE7D6;font-size:13px;color:#3A2E22;font-family:Arial,sans-serif;line-height:1.5">' +
      '<strong>' + esc(f.id) + '</strong> &middot; ' + esc(f.titre) + '<br>' +
      'Fin de disponibilité : ' + (f.dateFinFr ? esc(f.dateFinFr) : '<em>inconnue</em>') + '<br>' +
      '<span style="color:#9A9182;font-size:12px">Plus dans tes favoris Canal+ (étoile « Playlist » vide).</span><br>' +
      liens +
      '</td></tr>';
  }

  function listeSimple(titreSection, aide, liste) {
    if (liste.length === 0) return "";
    return '<div style="margin-top:22px">' +
      '<div style="font-size:12px;letter-spacing:1px;color:#B5622B;font-family:Arial,sans-serif;font-weight:bold">' + titreSection + ' (' + liste.length + ')</div>' +
      '<div style="font-size:12px;color:#9A9182;font-family:Arial,sans-serif;margin:3px 0 4px">' + aide + '</div>' +
      '<div style="font-size:13px;color:#3A2E22;font-family:Arial,sans-serif;line-height:1.6">' +
      liste.map(function (f) { return '<strong>' + esc(f.id) + '</strong> &middot; ' + esc(f.titre); }).join('<br>') +
      '</div></div>';
  }

  const blocPrincipal = aProposer.length === 0 ? "" :
    '<div style="margin-top:22px">' +
    '<div style="font-size:12px;letter-spacing:1px;color:#B5622B;font-family:Arial,sans-serif;font-weight:bold">PLUS DANS TES FAVORIS CANAL+ (' + aProposer.length + ')</div>' +
    '<div style="font-size:12px;color:#9A9182;font-family:Arial,sans-serif;margin:3px 0 4px">Souvent des films vus. « Retirer » les supprime de CinéMaison ; « Conserver » les garde (dates toujours suivies) et ce mail ne les reproposera plus.</div>' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse">' +
    aProposer.map(ligneFiche).join("") + '</table></div>';

  const resume = '<div style="font-size:13px;color:#3A2E22;font-family:Arial,sans-serif;line-height:1.6">' +
    '<strong>' + testees + '</strong> fiche(s) contrôlée(s) sur Canal+ : ' +
    (aProposer.length === 0
      ? (indisponibles.length === 0
          ? 'toutes sont encore dans tes favoris. <strong>RAS.</strong>'
          : 'aucune n\'a quitté tes favoris.')
      : '<strong>' + aProposer.length + '</strong> ne sont plus dans tes favoris.') +
    (indisponibles.length > 0 ? ' <strong>' + indisponibles.length + '</strong> affichent « Contenu indisponible ».' : '') +
    (dejaGardees > 0 ? ' (' + dejaGardees + ' déjà gardée(s) volontairement hors liste, non reproposées.)' : '') +
    '</div>';

  return (
    '<!DOCTYPE html><html><head><meta charset="UTF-8">' +
    '<meta name="color-scheme" content="light only">' +
    '<meta name="supported-color-schemes" content="light only">' +
    '</head><body style="margin:0;padding:0;background:#F5EFE0">' +
    '<div style="background:#F5EFE0;padding:24px 12px">' +
    '<div style="background:#FFFBF2;border-radius:8px;padding:28px 22px;max-width:560px;margin:0 auto;font-family:Georgia,serif">' +
    '<div style="font-size:22px;font-weight:bold;color:#3A2E22">CINÉ<span style="color:#B5622B">MAISON</span></div>' +
    '<div style="font-size:11px;letter-spacing:1.5px;color:#B5622B;margin-top:4px;font-family:Arial,sans-serif">CANAL+ &middot; FAVORIS</div>' +
    '<div style="border-top:1px solid #E3D9C4;margin:16px 0"></div>' +
    resume + blocPrincipal +
    listeSimple("CONTENU INDISPONIBLE SUR CANAL+", "La page est encore en ligne mais affiche « Contenu indisponible » : le film a quitté Canal+. Rien n'est modifié ici ; à supprimer de CinéMaison si tu le souhaites.", indisponibles) +
    listeSimple("PAGE INTROUVABLE SUR CANAL+ (HTTP 404)", "Le film n'existe plus à cette adresse : à vérifier.", introuvables) +
    listeSimple("ÉTOILE ILLISIBLE (À VOIR À LA MAIN)", "Le script n'a pas su lire l'état de l'étoile sur ces pages.", indetermines) +
    '</div></div></body></html>'
  );
}

function traiterAlerteFavorisCanalV1_(corps) {
  const fiches = listeIdTitreCanalFavorisV1_(corps.fiches);
  const introuvables = listeIdTitreCanalFavorisV1_(corps.introuvables);
  const indetermines = listeIdTitreCanalFavorisV1_(corps.indetermines);
  const indisponibles = listeIdTitreCanalFavorisV1_(corps.indisponibles);
  const testees = Math.max(0, Number(corps.testees) || 0);

  const signature = "alerteFavorisCanal_" + testees + "_" +
    fiches.concat(introuvables, indetermines, indisponibles).map(function (f) { return f.id; }).join("|");
  if (dejaTraiteRecemment_(signature, DUREE_ANTI_DOUBLON_CANAL_SEC_)) {
    journal_("CANAL_FAVORIS", "MAIL", "IGNORE_DOUBLON_RECENT", "Requête identique déjà traitée récemment");
    return reponseJsonWebhook_({ ok: true, mailEnvoye: false, doublonIgnore: true });
  }

  const dansSheet = lireFichesCanalFavorisV1_(fiches.map(function (f) { return f.id; }));
  const aProposer = [];
  let dejaGardees = 0;
  fiches.forEach(function (f) {
    const s = dansSheet[f.id];
    if (!s) return; // fiche supprimée entre-temps : rien à proposer
    if (s.horsListe) { dejaGardees++; return; }
    aProposer.push({ id: f.id, titre: s.titre || f.titre, affiche: s.affiche, dateFinFr: s.dateFinFr });
  });

  const destinataires = destinatairesPourService_("AjoutAutoPrime");
  if (destinataires) {
    MailApp.sendEmail({
      to: destinataires,
      subject: aProposer.length === 0 && indisponibles.length === 0
        ? "CinéMaison - V2 - CANAL+ favoris : RAS"
        : "CinéMaison - V2 - CANAL+ favoris (" +
          [aProposer.length > 0 ? aProposer.length + " plus dans tes favoris" : "",
           indisponibles.length > 0 ? indisponibles.length + " contenu(s) indisponible(s)" : ""]
            .filter(function (x) { return x; }).join(", ") + ")",
      htmlBody: construireHtmlCanalFavorisV1_(aProposer, introuvables, indetermines, testees, dejaGardees, indisponibles),
    });
  }

  journal_(
    "CANAL_FAVORIS", "MAIL", destinataires ? "OK" : "IGNORE_SANS_DESTINATAIRE",
    "Testées=" + testees + " | A proposer=" + aProposer.length + " | Déjà gardées=" + dejaGardees +
    " | 404=" + introuvables.length + " | Illisibles=" + indetermines.length +
    " | Indisponibles=" + indisponibles.length +
    (aProposer.length > 0 ? " | " + aProposer.map(function (f) { return f.id; }).join(",") : "")
  );

  return reponseJsonWebhook_({ ok: true, mailEnvoye: !!destinataires, aProposer: aProposer.length });
}


/**
 * DIAGNOSTIC (01/01/2027) -- LECTURE SEULE, ne modifie rien.
 * Interroge le Worker Canal+ pour les 3 films constatés « Contenu
 * indisponible » et affiche dans le journal ce qu'il renvoie : code HTTP,
 * statut de disponibilité et textes contenant « disponible » (le Worker ne
 * garde que ceux-là, « indisponible » en fait partie). Sert à savoir si la
 * mention est visible dans les données de Canal+ (donc détectable par le
 * contrôle des dates) ou seulement sur la page affichée.
 * À lancer une fois dans l'éditeur, puis copier le journal d'exécution.
 */
function diagnostiquerContenuIndisponibleCanalV1() {
  const base = String(lireConfig_("CanalWorkerUrl", CANAL_WORKER_BASE_V4)).replace(/\/+$/, "");
  const films = [
    { id: "FILM0318", titre: "Sabrina", contentId: "969933_50662" },
    { id: "FILM0358", titre: "Vendredi 13 chapitre 6", contentId: "5972653_50662" },
    { id: "FILM1211", titre: "48 heures de plus", contentId: "824866_50662" },
  ];
  films.forEach(function (f) {
    try {
      const rep = UrlFetchApp.fetch(
        base + "/canal/detail?contentId=" + encodeURIComponent(f.contentId) + "&title=" + encodeURIComponent(f.titre),
        { muteHttpExceptions: true, headers: enTetesWorkerCanalV1_() }
      );
      const code = rep.getResponseCode();
      let r = null;
      try { r = JSON.parse(rep.getContentText()).result; } catch (e) { /* réponse non JSON */ }
      Logger.log(f.id + " · " + f.titre + " : Worker HTTP " + code);
      if (!r) { Logger.log("  réponse illisible : " + rep.getContentText().slice(0, 300)); return; }
      Logger.log("  Canal HTTP=" + r.httpStatus + " | statut=" + r.statutDisponibilite + " | date=" + (r.dateDisponibilite || "-"));
      Logger.log("  texte=" + (r.texteDisponibiliteOriginal || "-") + " | commentaire=" + (r.commentaireDisponibilite || "-"));
      Logger.log("  textes 'disponible' vus : " + JSON.stringify(r.debugDisponibilite || []));
    } catch (e) {
      Logger.log(f.id + " · " + f.titre + " : erreur " + e.message);
    }
  });
}


/**
 * DIAGNOSTIC (01/01/2027) -- LECTURE SEULE, ne modifie rien.
 * Compare la liste de favoris renvoyée par le Worker (/canal/playlist) avec
 * les CanalContentId déjà présents dans l'onglet Films. Affiche dans le
 * journal : nombre de films reçus, pages parcourues, arrêt éventuel sur la
 * limite de pages, et les films Canal+ absents de CinéMaison (titres).
 * À lancer une fois dans l'éditeur, puis copier le journal d'exécution.
 */
function diagnostiquerListeCompleteCanalV1() {
  const base = String(lireConfig_("CanalWorkerUrl", CANAL_WORKER_BASE_V4)).replace(/\/+$/, "");
  const rep = UrlFetchApp.fetch(base + "/canal/playlist", { muteHttpExceptions: true, headers: enTetesWorkerCanalV1_() });
  Logger.log("Worker /canal/playlist : HTTP " + rep.getResponseCode());
  let d = null;
  try { d = JSON.parse(rep.getContentText()); } catch (e) { /* non JSON */ }
  if (!d) { Logger.log("Réponse illisible : " + rep.getContentText().slice(0, 400)); return; }
  if (!d.ok) { Logger.log("Réponse en erreur : " + JSON.stringify(d).slice(0, 600)); return; }

  const st = d.stats || {};
  const pg = d.paging || {};
  Logger.log("Pages lues=" + st.pagesFetched + " | reçus=" + st.receivedItems + " | uniques=" + st.uniqueItems +
    " | doublons=" + st.duplicatesRemoved + " | arrêt sur limite de pages=" + st.truncated);
  Logger.log("Canal annonce nbContents=" + pg.nbContents + " | page suivante=" + pg.hasNextPage);

  const films = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Films");
  const donnees = films.getDataRange().getValues();
  const h = indexEntetesStreamingV1_(donnees[0]);
  const connus = {};
  for (let i = 1; i < donnees.length; i++) {
    const c = h.CanalContentId !== undefined ? String(donnees[i][h.CanalContentId] || "").trim() : "";
    if (c) connus[c] = true;
  }
  const contenus = Array.isArray(d.contents) ? d.contents : [];
  const absents = contenus.filter(function (c) { return c.contentId && !connus[c.contentId]; });
  Logger.log("Dans la liste Canal+ ET déjà dans CinéMaison : " + (contenus.length - absents.length));
  Logger.log("Dans la liste Canal+ mais PAS dans CinéMaison : " + absents.length);
  absents.slice(0, 60).forEach(function (c) {
    Logger.log("  " + c.contentId + " · " + c.titre + (c.typeContenu ? " (" + c.typeContenu + ")" : "") + (c.chaine ? " [" + c.chaine + "]" : ""));
  });
  if (absents.length > 60) Logger.log("  ... et " + (absents.length - 60) + " autre(s)");
}
