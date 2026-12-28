/**
 * ============================================================
 * CinéMaison V4
 * Script  : 40_ECARTS_DUREE_TMDB.js
 * Rôle    : Contrôle « écarts de durée » -- compare la durée écrite dans Films avec la
 *           durée de TMDb et envoie un MAIL des films dont l'écart dépasse 5 minutes.
 * Version : 1.2 (28/12/2026)
 * Dépendances : 00_CONFIG.js, 01_UTILS.js, 15_DIGEST_EMAIL.js, 16_DIAGNOSTIC_DOUBLONS.js
 * ============================================================
 *
 * V1.2 (28/12/2026) : correctif -- la durée TMDb est maintenant lue en français (language=fr-FR), comme
 * le fait l'enrichissement des fiches et comme l'affiche le site TMDb en français. Sans cela, TMDb
 * renvoie la durée « anglaise », parfois très différente (God Is a Bullet : 2h35 au lieu de 1h55),
 * et le rapport signalait de faux écarts.
 *
 * V1.1 (27/12/2026) : second contrôle à 10 minutes (rapportEcartsDureeTmdb10MinV1), demandé par Ben ;
 * le contrôle à 5 minutes (rapportEcartsDureeTmdbV1) est conservé tel quel. Le seuil devient un paramètre.
 *
 * Demandé par Ben (27/12/2026) : FILM0874 « A Sun » est resté à « 3min » alors que ses
 * identifiants avaient été corrigés (l'enrichissement ne remplace jamais une durée déjà
 * présente). Seuil choisi : plus de 5 minutes. Résultat : un mail, RIEN n'est modifié.
 *
 * À lancer à la main dans Apps Script : rapportEcartsDureeTmdbV1() (seuil 5 min)
 * ou rapportEcartsDureeTmdb10MinV1() (seuil 10 min).
 *
 * Règles :
 *  - seulement les films (Type = Film, TMDbID non marqué série) avec un TMDbID et une durée écrite ;
 *  - les fiches « deux versions d'un même film » (même titre et même année, plusieurs fiches)
 *    sont ignorées : un écart y est voulu (Blade Runner 1h51 / 1h57) ;
 *  - une durée TMDb absente ou nulle est ignorée (comptée à part) ;
 *  - aucun appel d'écriture : ni Sheet, ni TMDb autre que la lecture de la fiche film.
 *
 * Pour corriger un film : vider la cellule « Duree » de sa ligne, puis « Redemander une
 * vérification » dans l'app (la durée TMDb est alors reprise).
 */

const ECARTS_DUREE_SEUIL_MIN_V1 = 5;
const ECARTS_DUREE_LOT_V1 = 20;
const ECARTS_DUREE_BUDGET_MS_V1 = 5 * 60 * 1000;

/** Calcule la liste des écarts (sans mail). Testable seul. */
function calculerEcartsDureeTmdbV1_(seuilMin) {
  seuilMin = seuilMin || ECARTS_DUREE_SEUIL_MIN_V1;
  const debut = Date.now();
  const sheet = getSheet_(SHEETS.FILMS);
  if (!sheet) throw new Error("Onglet Films introuvable");
  const apiKey = lireConfig_("TMDbApiKey", "");
  if (!apiKey) throw new Error("Clé TMDb absente de la configuration");

  const data = sheet.getDataRange().getValues();
  const h = headers_(data[0]);

  // Fiches en double (même titre + année) : versions voulues, ignorées.
  const compte = {};
  const cleTitre = function(row) {
    return cleanTitle_(get_(row, h, "Titre")).toLowerCase() + "|" + String(get_(row, h, "Annee") || "");
  };
  for (let i = 1; i < data.length; i++) {
    if (!get_(data[i], h, "ID")) continue;
    const k = cleTitre(data[i]);
    compte[k] = (compte[k] || 0) + 1;
  }

  const stats = { films: 0, sansTmdb: 0, sansDuree: 0, versions: 0, tmdbSansDuree: 0, erreurs: 0, nonVerifies: 0 };
  const aVerifier = [];

  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    const id = get_(row, h, "ID");
    if (!id) continue;
    if (String(get_(row, h, "Type") || "") !== "Film" || tmdbEstSerieV1_(get_(row, h, "TMDbSerie"))) continue;
    stats.films++;
    const tmdbId = String(get_(row, h, "TMDbID") || "").replace(/\.0+$/, "").trim();
    if (!/^\d+$/.test(tmdbId)) { stats.sansTmdb++; continue; }
    const ecrite = dureeEnMinutesDoublonsV1_(get_(row, h, "DureeMinutes")) ||
                   dureeEnMinutesDoublonsV1_(get_(row, h, "Duree"));
    if (!ecrite) { stats.sansDuree++; continue; }
    if (compte[cleTitre(row)] > 1) { stats.versions++; continue; }
    aVerifier.push({
      id: id,
      titre: cleanTitle_(get_(row, h, "Titre")),
      annee: get_(row, h, "Annee") ? String(get_(row, h, "Annee")).replace(/\.0+$/, "") : "",
      affiche: get_(row, h, "Affiche") || "",
      tmdbId: tmdbId,
      ecrite: ecrite
    });
  }

  const ecarts = [];
  for (let d = 0; d < aVerifier.length; d += ECARTS_DUREE_LOT_V1) {
    if (Date.now() - debut > ECARTS_DUREE_BUDGET_MS_V1) {
      stats.nonVerifies = aVerifier.length - d;
      break;
    }
    const lot = aVerifier.slice(d, d + ECARTS_DUREE_LOT_V1);
    const requetes = lot.map(function(f) {
      return {
        url: "https://api.themoviedb.org/3/movie/" + encodeURIComponent(f.tmdbId) + "?api_key=" + encodeURIComponent(apiKey) + "&language=fr-FR",
        muteHttpExceptions: true
      };
    });
    let reponses;
    try {
      reponses = UrlFetchApp.fetchAll(requetes);
    } catch (e) {
      stats.erreurs += lot.length;
      continue;
    }
    reponses.forEach(function(rep, j) {
      const f = lot[j];
      if (rep.getResponseCode() !== 200) { stats.erreurs++; return; }
      let json;
      try { json = JSON.parse(rep.getContentText()); } catch (e) { stats.erreurs++; return; }
      const tmdbMin = Number(json.runtime) || 0;
      if (!tmdbMin) { stats.tmdbSansDuree++; return; }
      const ecart = Math.abs(f.ecrite - tmdbMin);
      if (ecart > seuilMin) {
        ecarts.push({
          id: f.id, titre: f.titre, annee: f.annee, affiche: f.affiche,
          ecrite: f.ecrite, tmdb: tmdbMin, ecart: ecart
        });
      }
    });
    Utilities.sleep(300);
  }

  ecarts.sort(function(a, b) { return b.ecart - a.ecart; });
  return { ecarts: ecarts, stats: stats, verifies: aVerifier.length - stats.nonVerifies };
}

function formaterMinutesEcartsDureeV1_(m) {
  const hh = Math.floor(m / 60), mm = m % 60;
  return hh ? hh + "h" + (mm < 10 ? "0" : "") + mm : mm + " min";
}

function construireHtmlEcartsDureeTmdbV1_(resultat, seuilMin) {
  seuilMin = seuilMin || ECARTS_DUREE_SEUIL_MIN_V1;
  const e = escaperHtmlDigestV1_;
  const s = resultat.stats;
  const lignes = resultat.ecarts.map(function(f) {
    const img = f.affiche ? '<img src="' + e(f.affiche) + '" width="46" style="border-radius:4px;display:block" alt="">' : "";
    return '<tr>' +
      '<td style="padding:8px 10px 8px 0;vertical-align:top;width:50px">' + img + '</td>' +
      '<td style="padding:8px 0;vertical-align:middle;font-family:Arial,sans-serif;font-size:14px;color:#3A2E22">' +
        '<b>' + e(f.titre) + '</b>' + (f.annee ? ' (' + e(f.annee) + ')' : '') +
        '<br><span style="font-size:12px;color:#8A7B6A">' + e(f.id) + '</span></td>' +
      '<td style="padding:8px 0 8px 10px;vertical-align:middle;text-align:right;font-family:Arial,sans-serif;font-size:13px;color:#3A2E22;white-space:nowrap">' +
        'Écrite : <b>' + e(formaterMinutesEcartsDureeV1_(f.ecrite)) + '</b><br>TMDb : <b>' + e(formaterMinutesEcartsDureeV1_(f.tmdb)) + '</b><br>' +
        '<span style="color:#B5542A">écart ' + f.ecart + ' min</span></td></tr>';
  }).join('<tr><td colspan="3" style="border-bottom:1px solid #EFE7D6"></td></tr>');

  const resume = 'Films comparés : ' + resultat.verifies + '. ' +
    'Ignorés : ' + s.versions + ' fiche(s) en deux versions, ' + s.sansTmdb + ' sans TMDbID, ' +
    s.sansDuree + ' sans durée écrite, ' + s.tmdbSansDuree + ' sans durée chez TMDb.' +
    (s.erreurs ? ' Erreurs TMDb : ' + s.erreurs + '.' : '') +
    (s.nonVerifies ? ' <b>Contrôle incomplet : ' + s.nonVerifies + ' film(s) non vérifiés, relance-le.</b>' : '');

  return '<div style="max-width:620px;margin:0 auto;padding:16px;background:#FBF7EF">' +
    '<div style="font-family:Arial,sans-serif;font-size:12px;letter-spacing:1px;color:#8A7B6A">CINÉMAISON</div>' +
    '<h2 style="font-family:Georgia,serif;color:#3A2E22;margin:6px 0 4px">Écarts de durée avec TMDb : ' + resultat.ecarts.length + ' film(s)</h2>' +
    '<p style="font-family:Arial,sans-serif;font-size:13px;color:#6B5D4D;margin:0 0 12px">Seuil : plus de ' + seuilMin + ' minutes. Rien n\'a été modifié.</p>' +
    (lignes ? '<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">' + lignes + '</table>'
            : '<p style="font-family:Arial,sans-serif;font-size:14px;color:#2E9E62">Aucun écart : toutes les durées concordent.</p>') +
    '<p style="font-family:Arial,sans-serif;font-size:12px;color:#8A7B6A;margin-top:14px">' + resume + '</p>' +
    '<p style="font-family:Arial,sans-serif;font-size:12px;color:#8A7B6A">Pour corriger un film : vide la cellule « Duree » de sa ligne dans le Sheet, puis « Redemander une vérification » dans l\'app. Une durée différente peut aussi être normale (version longue, montage, plateforme) : vérifie avant de corriger.</p>' +
    '</div>';
}

/** Compare les durées avec un seuil donné et envoie le mail. */
function rapportEcartsDureeTmdbSeuilV1_(seuilMin) {
  const resultat = calculerEcartsDureeTmdbV1_(seuilMin);
  const destinataires = destinatairesPourService_("AjoutAutoPrime");
  if (!destinataires) {
    journal_("ECARTS_DUREE", "RAPPORT", "IGNORE", "Aucun destinataire configuré");
    return resultat;
  }
  MailApp.sendEmail({
    to: destinataires,
    subject: "CinéMaison - V2 - Écarts de durée avec TMDb (seuil " + seuilMin + " min) : " + resultat.ecarts.length + " film(s)",
    htmlBody: construireHtmlEcartsDureeTmdbV1_(resultat, seuilMin)
  });
  journal_("ECARTS_DUREE", "RAPPORT", "OK", "Seuil=" + seuilMin + " | Ecarts=" + resultat.ecarts.length + " | Verifies=" + resultat.verifies);
  return resultat;
}

/** À lancer à la main : seuil 5 minutes (contrôle V1 d'origine). */
function rapportEcartsDureeTmdbV1() {
  return rapportEcartsDureeTmdbSeuilV1_(5);
}

/** À lancer à la main : seuil 10 minutes (seulement les écarts importants). */
function rapportEcartsDureeTmdb10MinV1() {
  return rapportEcartsDureeTmdbSeuilV1_(10);
}
