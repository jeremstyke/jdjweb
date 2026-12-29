/* Vide ta tête - messagerie (mélange WhatsApp et Telegram).
   L'IA en premier, puis les conversations à deux, les groupes et les canaux. Photos, vocaux, fichiers, réactions,
   réponses, modifier, épingler, coches lu, « écrit... », temps réel, notifications, profils avec statut,
   recherche par pseudo et canaux publics (@nom). L'IA répond quand on écrit @IA. Serveur : fonction vtt-chat. */
(function () {
  "use strict";
  var V = window.VTT, SB = "https://txvrlvcxfnylnrpdrxtt.supabase.co", API = SB + "/functions/v1/vtt-chat";
  var PUB = "sb_publishable_7aA-njoU5fU2ialO0ExwQQ_REHjAEIe";
  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function txt(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>').replace(/(^|\s)(@IA)\b/gi, '$1<span class="ment">$2</span>').replace(/\n/g, "<br>"); }
  function appel(a, b) {
    b = b || {}; b.a = a; if (V.S.tok) b.t = V.S.tok;
    return fetch(API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._s = r.status; return j; }); });
  }
  V.chatAppel = appel;
  function heure(iso) { return new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }); }
  function quand(iso) {
    var d = new Date(iso), n = new Date();
    if (d.toDateString() === n.toDateString()) return heure(iso);
    var hier = new Date(Date.now() - 864e5); if (d.toDateString() === hier.toDateString()) return "Hier";
    return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  }
  function jour(iso) {
    var d = new Date(iso), n = new Date(); if (d.toDateString() === n.toDateString()) return "Aujourd'hui";
    var hier = new Date(Date.now() - 864e5); if (d.toDateString() === hier.toDateString()) return "Hier";
    return d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  }
  function vu(iso) {
    if (!iso) return ""; var m = (Date.now() - new Date(iso)) / 60000;
    if (m < 3) return "en ligne"; if (m < 60) return "vu il y a " + Math.round(m) + " min";
    return "vu " + (new Date(iso).toDateString() === new Date().toDateString() ? "à " + heure(iso) : quand(iso).toLowerCase() + " à " + heure(iso));
  }
  function initiale(n) { return esc((n || "?").trim().charAt(0).toUpperCase()); }
  var COUL = ["#5B4BC4", "#0F766E", "#B45309", "#9B2C2C", "#1F4E79", "#7C3AED", "#BE185D"];
  function coul(s) { var h = 0; for (var i = 0; i < (s || "").length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return COUL[h % COUL.length]; }
  var ICO = { groupe: "👥", canal: "📣" };
  function av(nom, img, type, cl) {
    if (img) return '<span class="av ' + (cl || "") + '"><img src="' + esc(img) + '" alt="" loading="lazy"></span>';
    return '<span class="av ' + (cl || "") + '" style="background:' + coul(nom || "?") + '">' + (ICO[type] || initiale(nom)) + "</span>";
  }
  function taille(o) { return o > 1048576 ? (o / 1048576).toFixed(1).replace(".", ",") + " Mo" : Math.max(1, Math.round(o / 1024)) + " Ko"; }
  var LIEN = location.origin + location.pathname;
  // liens publics (avec la belle image d'aperçu) : à remplacer par le futur domaine
  var LIENS = "https://vtt-lien-production.up.railway.app";
  var REACS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];
  var STATUTS = ["🟢 Dispo", "💼 Au travail", "⛔ Occupé", "😴 Je dors", "🚗 Sur la route", "🏖️ En vacances", "🎮 Je joue", "🔋 Batterie faible"];

  /* ---------- temps réel (Supabase Realtime, signal sans contenu) ---------- */
  var rt = null, rtPerso = null, rtSalon = null, rtOk = false, canal = null, monId = null;
  function rtCharge(cb) {
    if (window.supabase) { cb(); return; }
    var s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.1/dist/umd/supabase.js";
    s.onload = cb; s.onerror = function () {}; document.head.appendChild(s);
  }
  function rtClient() { if (!rt && window.supabase) rt = window.supabase.createClient(SB, PUB, { auth: { persistSession: false, autoRefreshToken: false } }); return rt; }
  function rtPersoOn() {
    if (!canal || rtPerso) return;
    rtCharge(function () {
      var c = rtClient(); if (!c || rtPerso) return;
      rtPerso = c.channel("vtt-u-" + canal).on("broadcast", { event: "liste" }, function () { chargeListe(); }).subscribe(function (st) { rtOk = st === "SUBSCRIBED"; });
    });
  }
  function rtSalonOn(id) {
    rtSalonOff();
    rtCharge(function () {
      var c = rtClient(); if (!c || id !== cour) return;
      rtSalon = c.channel("vtt-" + id)
        .on("broadcast", { event: "nouveau" }, function () { if (id === cour) charge(false); })
        .on("broadcast", { event: "maj" }, function () { if (id === cour) charge(true, false, true); })
        .on("broadcast", { event: "lu" }, function (p) { if (id === cour && p.payload && p.payload.uid !== monId) charge(true, false, true); })
        .on("broadcast", { event: "ecrit" }, function (p) { if (id === cour && p.payload && p.payload.uid !== monId) ecritPar(p.payload.nom); })
        .subscribe();
    });
  }
  function rtSalonOff() { if (rtSalon && rt) { try { rt.removeChannel(rtSalon); } catch (e) {} } rtSalon = null; }

  /* ---------- liste des conversations (accueil) ---------- */
  var salons = [], pseudo = null, monAvatar = null, monStatut = "", tListe = null, onglet = "tout", cherche = "", trouves = null;
  function badgeApp(n) {
    var b = $("#msgBadge"); if (b) { b.hidden = !n; b.textContent = n > 99 ? "99+" : n; }
    try { document.title = (n ? "(" + n + ") " : "") + "Vide ta tête"; } catch (e) {}
    try { if (navigator.setAppBadge) { if (n) navigator.setAppBadge(n); else navigator.clearAppBadge(); } } catch (e) {}
  }
  function apercuDernier(s) {
    if (!s.dernier) return s.type === "canal" ? "Canal · " + s.membres + " abonné" + (s.membres > 1 ? "s" : "") : s.type === "duo" ? "Dis bonjour 👋" : "Invite tes amis avec le lien";
    var d = s.dernier, pre = d.moi ? (d.lu ? '<i class="tk lu">✓✓</i>' : '<i class="tk">✓</i>') : (s.type !== "duo" && d.auteur !== "Toi" ? esc(d.auteur) + " : " : d.auteur === "IA" ? "IA : " : "");
    return pre + esc(d.texte.replace(/\*\*/g, ""));
  }
  function vueListe() {
    var z = $("#msgListe"); if (!z) return;
    document.querySelectorAll("[data-onglet]").forEach(function (b) { b.classList.toggle("on", b.dataset.onglet === onglet); });
    var ia = '<button type="button" class="conv conv-ia" data-go="assistant"><span class="av ia"><img src="logo-96.png" alt=""></span><span class="ct"><b>Vide ta tête <em>IA</em></b><small>Ton assistant perso : demande-lui tout</small></span><span class="meta"><small>📌</small></span></button>';
    var notif = V.notifBandeau ? V.notifBandeau() : "";
    if (!V.S.tok) {
      z.innerHTML = ia + '<div class="msg-vide"><p><b>Discute avec tes amis</b></p><p>Conversations à deux, groupes et canaux, avec l\'IA que tu appelles en écrivant @IA.</p><button type="button" class="btn main" data-go="moi">Créer mon compte gratuit</button></div>';
      return;
    }
    if (pseudo === "") { z.innerHTML = ia + pseudoForm(); return; }
    var q = cherche.toLowerCase();
    var L = salons.filter(function (s) {
      if (onglet === "duo" && s.type !== "duo") return false;
      if (onglet === "groupe" && s.type !== "groupe") return false;
      if (onglet === "canal" && s.type !== "canal") return false;
      return !q || (s.nom || "").toLowerCase().indexOf(q) >= 0 || (s.dernier && s.dernier.texte.toLowerCase().indexOf(q) >= 0);
    });
    var h = notif + ((onglet === "tout" || onglet === "duo") && !q ? ia : "");
    h += L.map(function (s) {
      return '<button type="button" class="conv' + (s.nonlus ? " nonlu" : "") + '" data-salon="' + esc(s.id) + '">' + av(s.nom || s.id, s.avatar, s.type) + '<span class="ct"><b>' + esc(s.nom || "Conversation") + (s.type === "canal" ? ' <em class="ty">canal</em>' : "") + "</b><small>" + apercuDernier(s) + '</small></span><span class="meta"><small>' + (s.last_at ? quand(s.last_at) : "") + "</small>" + (s.nonlus ? '<i class="nl">' + (s.nonlus > 99 ? "99+" : s.nonlus) + "</i>" : "") + "</span></button>";
    }).join("");
    if (trouves && q.length >= 2) {
      if (trouves.gens.length) h += '<p class="lab msg-lab">Personnes</p>' + trouves.gens.map(function (g) { return '<button type="button" class="conv" data-duo="' + esc(g.id) + '">' + av(g.nom, g.avatar) + '<span class="ct"><b>' + esc(g.nom) + "</b><small>" + esc(g.statut || "Envoyer un message") + "</small></span></button>"; }).join("");
      if (trouves.publics && trouves.publics.length) h += '<p class="lab msg-lab">Canaux et groupes publics</p>' + trouves.publics.map(function (g) { return '<button type="button" class="conv" data-public="' + esc(g.code) + '">' + av(g.nom, g.avatar, g.type) + '<span class="ct"><b>' + esc(g.nom) + "</b><small>@" + esc(g.handle || "") + (g.description ? " · " + esc(g.description) : "") + "</small></span></button>"; }).join("");
    }
    if (!L.length && !(trouves && q.length >= 2 && (trouves.gens.length || (trouves.publics || []).length))) {
      h += q ? '<p class="sl-vide">Rien trouvé pour « ' + esc(cherche) + ' ».' + (q.length < 2 ? "" : " Essaie un autre pseudo.") + "</p>"
        : '<div class="msg-vide"><p><b>' + (onglet === "groupe" ? "Aucun groupe" : onglet === "canal" ? "Aucun canal" : "Aucune conversation pour l'instant") + '</b></p><p>Touche « + Nouveau » pour trouver un ami par son pseudo, créer un groupe ou un canal, ou envoyer un lien d\'invitation.</p></div>';
    }
    z.innerHTML = h;
  }
  function pseudoForm() { return '<div class="msg-vide"><p><b>Choisis ton nom</b></p><p>C\'est le nom que tes amis verront. Ils pourront te trouver avec.</p><input id="psIn" class="ps-in" maxlength="30" placeholder="Ton prénom ou ton pseudo"><button type="button" class="btn main" id="psOk">C\'est parti</button></div>'; }
  function chargeListe() {
    if (!V.S.tok) { vueListe(); return; }
    appel("salons").then(function (j) {
      if (!j.salons) return;
      salons = j.salons; pseudo = j.pseudo || ""; monAvatar = j.avatar; monStatut = j.statut || ""; monId = j.id || monId;
      if (j.canal && j.canal !== canal) { canal = j.canal; rtPersoOn(); }
      var mb = $("#msgMoi"); if (mb) mb.innerHTML = av(pseudo || "?", monAvatar, null, "petit");
      badgeApp(salons.reduce(function (t, s) { return t + (s.nonlus || 0); }, 0));
      if (V.cur() === "messages") vueListe();
    });
  }
  var tCh = null;
  function chercher(v) {
    cherche = v.trim(); vueListe(); clearTimeout(tCh);
    if (cherche.length < 2 || !V.S.tok) { trouves = null; return; }
    tCh = setTimeout(function () { var q = cherche; appel("chercher", { q: q }).then(function (j) { if (q !== cherche) return; trouves = { gens: j.gens || [], publics: j.publics || [] }; vueListe(); }); }, 350);
  }

  /* ---------- nouvelle conversation ---------- */
  function feuilleNouv(ouvre) { var f = $("#msgNouv"); if (f) f.hidden = !ouvre; if (ouvre) { $("#nouvForm").hidden = true; } }
  function creer(type) {
    var nom = "";
    if (type !== "duo") { nom = ($("#nouvNom").value || "").trim(); if (!nom) { $("#nouvNom").focus(); V.toast(type === "canal" ? "Donne un nom à ton canal." : "Donne un nom à ton groupe."); return; } }
    appel("creer", { type: type, nom: nom, handle: type === "duo" ? "" : ($("#nouvH").value || ""), description: type === "canal" ? ($("#nouvDesc").value || "") : "" }).then(function (j) {
      if (!j.id) { V.toast(j.error === "quota" ? "Trop de conversations créées aujourd'hui." : j.error === "pris" ? "Ce @nom est déjà pris." : j.error === "handle" ? "@nom : 4 à 30 caractères, lettres sans accent, chiffres ou _." : "Création impossible, réessaie."); return; }
      feuilleNouv(false); ouvrir(j.id, true);
    });
  }
  function duoAvec(user) {
    appel("duo_avec", { user: user }).then(function (j) { if (j.id) { feuilleNouv(false); ouvrir(j.id); } else V.toast("Impossible d'ouvrir cette conversation."); });
  }

  /* ---------- conversation ---------- */
  var cour = null, msgs = [], dernier = 0, tPoll = null, info = null, envoi = false, repondA = null, edite = null, plusAnciens = false;
  function ouvrir(id, partager) {
    cour = id; msgs = []; dernier = 0; info = null; repondA = null; edite = null; barreCompose();
    V.go("salon");
    $("#slNom").textContent = "..."; $("#slSous").textContent = ""; $("#slAv").innerHTML = ""; $("#slEp").hidden = true;
    $("#slFil").innerHTML = '<p class="sl-charge">Chargement...</p>'; $("#slPanneau").hidden = true;
    charge(true, partager);
    rtSalonOn(id);
    clearInterval(tPoll); tPoll = setInterval(function () { if (V.cur() === "salon" && !document.hidden) charge(false); }, rtSalon ? 8000 : 3500);
    setTimeout(function () { clearInterval(tPoll); tPoll = setInterval(function () { if (V.cur() === "salon" && !document.hidden) charge(false); }, rtSalon ? 9000 : 3500); }, 4000);
  }
  function autreDuo() { return info ? info.membres.filter(function (m) { return !m.moi; })[0] : null; }
  function sousTitre() {
    if (!info) return ""; var s = info.salon, n = info.membres.length;
    if (s.type === "duo") { var o = autreDuo(); if (!o) return "Envoie le lien à ton ami"; var v = vu(o.vu); return v === "en ligne" ? "en ligne" : (o.statut || v || "Conversation privée"); }
    return (s.type === "canal" ? (s.public && s.handle ? "@" + s.handle + " · " : "Canal · ") + n + " abonné" : "Groupe · " + n + " membre") + (n > 1 ? "s" : "");
  }
  var tEcrit = null;
  function ecritPar(nom) {
    var el = $("#slSous"); el.textContent = (nom === "IA" ? "✨ L'IA" : nom) + " écrit..."; el.classList.add("ecrit");
    clearTimeout(tEcrit); tEcrit = setTimeout(function () { el.classList.remove("ecrit"); el.textContent = sousTitre(); }, nom === "IA" ? 40000 : 4500);
  }
  function charge(tout, partager, garder) {
    var id = cour;
    appel("msgs", { salon: id, apres: tout ? 0 : dernier }).then(function (j) {
      if (id !== cour) return;
      if (j._s === 403) { V.toast("Tu ne fais plus partie de cette conversation."); V.go("messages"); return; }
      if (!j.salon) return;
      info = j; var s = j.salon, o = autreDuo();
      $("#slNom").textContent = s.type === "duo" ? (o ? o.nom : "En attente de ton ami") : s.nom;
      $("#slAv").innerHTML = s.type === "duo" ? av(o ? o.nom : "?", o && o.avatar) : av(s.nom, s.avatar, s.type);
      if (!$("#slSous").classList.contains("ecrit")) $("#slSous").textContent = sousTitre();
      var ep = $("#slEp"); ep.hidden = !s.epingle; if (s.epingle) { ep.dataset.id = s.epingle.id; $("#slEpT").textContent = s.epingle.texte; }
      var peut = s.type !== "canal" || s.role === "admin";
      $("#slCompose").hidden = !peut; $("#slLecture").hidden = peut;
      var nouv = j.msgs.filter(function (m) { return m.id > dernier; });
      if (tout) { var anc = garder ? msgs.filter(function (m) { return j.msgs.length && m.id < j.msgs[0].id && !m.envoi; }) : []; msgs = anc.concat(j.msgs); plusAnciens = garder && anc.length ? plusAnciens : !!j.plus; }
      else msgs = msgs.concat(nouv);
      if (msgs.length) dernier = Math.max(dernier, msgs[msgs.length - 1].id);
      var enBas = window.innerHeight + window.scrollY > document.documentElement.scrollHeight - 160;
      if (tout || nouv.length) dessine(garder ? enBas : (tout || nouv.length > 0));
      if (nouv.some(function (m) { return m.ia; })) { var el = $("#slSous"); el.classList.remove("ecrit"); el.textContent = sousTitre(); }
      if (dernier && !document.hidden) appel("lu", { salon: id, id: dernier });
      if (partager || (tout && !garder && j.membres.length < 2 && s.invite && !msgs.filter(function (m) { return !m.sys; }).length)) inviter();
    });
  }
  function anciens() {
    if (!msgs.length) return; var id = cour, h0 = document.documentElement.scrollHeight;
    appel("msgs", { salon: id, avant: msgs[0].id }).then(function (j) {
      if (id !== cour || !j.msgs) return;
      msgs = j.msgs.concat(msgs); plusAnciens = !!j.plus; dessine(false);
      window.scrollTo({ top: document.documentElement.scrollHeight - h0 + window.scrollY });
    });
  }
  function coches(m) {
    if (!m.moi || !info || info.salon.type === "canal") return "";
    if (m.envoi) return '<i class="tk">🕓</i>';
    var autres = info.membres.filter(function (x) { return !x.moi; });
    var lu = autres.length && autres.every(function (x) { return x.lu >= m.id; });
    return lu ? '<i class="tk lu" title="Lu">✓✓</i>' : '<i class="tk" title="Envoyé">✓</i>';
  }
  function corps(m) {
    if (m.supprime) return '<i class="sup">🚫 Message supprimé</i>';
    var me = m.meta || {}, h = "";
    if (m.kind === "photo") h += '<img class="bl-img" src="' + esc(m.url) + '" alt="Photo" loading="lazy" data-zoom' + (me.l && me.h ? ' style="aspect-ratio:' + me.l + "/" + me.h + '"' : "") + ">";
    else if (m.kind === "vocal") h += '<audio class="bl-voc" controls preload="metadata" src="' + esc(m.url) + '"></audio>' + (me.duree ? '<small class="voc-d">🎤 ' + Math.floor(me.duree / 60) + ":" + String(Math.round(me.duree % 60)).padStart(2, "0") + "</small>" : "");
    else if (m.kind === "fichier") h += '<a class="bl-fic" href="' + esc(m.url) + '" target="_blank" rel="noopener" download><span>📄</span><b>' + esc(me.nom || m.texte || "Fichier") + "</b>" + (me.taille ? "<small>" + taille(me.taille) + "</small>" : "") + "</a>";
    if (m.texte && m.kind !== "fichier") h += '<span class="tx">' + txt(m.texte) + "</span>";
    return h;
  }
  function dessine(bas) {
    var f = $("#slFil"), prev = null, h = "", jPrev = "";
    if (plusAnciens) h += '<button type="button" class="lien sl-plus" id="slPlus">Voir les messages plus anciens</button>';
    if (!msgs.length) h += '<p class="sl-vide">' + (info && info.salon.type === "canal" ? "Publie le premier message de ton canal." : "Écris le premier message. Écris @IA pour faire intervenir l'IA.") + "</p>";
    var duo = info && info.salon.type === "duo";
    msgs.forEach(function (m) {
      var j = jour(m.at); if (j !== jPrev) { h += '<p class="sl-jour">' + esc(j) + "</p>"; jPrev = j; prev = null; }
      if (m.sys) { h += '<p class="sl-sys">' + esc(m.texte.replace(/^👋 /, "")) + "</p>"; prev = null; return; }
      var suite = prev && prev.uid === m.uid && prev.ia === m.ia && (new Date(m.at) - new Date(prev.at)) < 300000;
      var cl = m.moi ? "moi" : m.ia ? "ia" : "eux", media = m.kind === "photo" && !m.supprime;
      var reac = Object.keys(m.reac || {}).map(function (e) { return '<button type="button" class="rc' + (m.mareac === e ? " moi" : "") + '" data-rc="' + m.id + '" data-e="' + esc(e) + '">' + e + (m.reac[e] > 1 ? " " + m.reac[e] : "") + "</button>"; }).join("");
      h += '<div class="bl ' + cl + (suite ? " suite" : "") + (media ? " media" : "") + '" data-m="' + m.id + '">' +
        (!m.moi && !suite && (!duo || m.ia) ? '<span class="aut"' + (m.ia ? "" : ' style="color:' + coul(m.auteur) + '"') + (m.uid ? ' data-prof="' + esc(m.uid) + '"' : "") + ">" + esc(m.ia ? "✨ IA" : m.auteur) + "</span>" : "") +
        '<div class="bt">' + (m.cite ? '<button type="button" class="cite" data-va="' + m.cite.id + '"><b>' + esc(m.cite.auteur) + "</b><span>" + esc(m.cite.texte) + "</span></button>" : "") + corps(m) +
        '<span class="hm">' + (m.modifie ? "modifié · " : "") + heure(m.at) + coches(m) + "</span></div>" + (reac ? '<div class="rcs">' + reac + "</div>" : "") + "</div>";
      prev = m;
    });
    f.innerHTML = h;
    if (bas) setTimeout(function () { window.scrollTo({ top: document.documentElement.scrollHeight }); }, 20);
  }
  function msgDe(id) { for (var i = 0; i < msgs.length; i++) if (msgs[i].id === id) return msgs[i]; return null; }

  /* ---------- écrire, répondre, modifier ---------- */
  function barreCompose() {
    var b = $("#slRep"); if (!b) return;
    if (edite) { b.hidden = false; b.innerHTML = '<span><b>Modifier le message</b><small>' + esc(edite.texte.slice(0, 80)) + '</small></span><button type="button" class="x" id="slRepX" aria-label="Annuler">×</button>'; }
    else if (repondA) { b.hidden = false; b.innerHTML = '<span><b>Répondre à ' + esc(repondA.ia ? "l'IA" : repondA.moi ? "toi" : repondA.auteur) + '</b><small>' + esc((repondA.kind === "photo" ? "📷 Photo " : repondA.kind === "vocal" ? "🎤 Message vocal" : repondA.kind === "fichier" ? "📎 " : "") + (repondA.texte || "").slice(0, 80)) + '</small></span><button type="button" class="x" id="slRepX" aria-label="Annuler">×</button>'; }
    else b.hidden = true;
    boutonEnvoi();
  }
  function boutonEnvoi() {
    var v = ($("#slTexte") || {}).value || "", e = $("#slEnvoi");
    if (!e) return; var micro = !v.trim() && !edite && window.MediaRecorder;
    e.textContent = micro ? "🎤" : "➤"; e.setAttribute("aria-label", micro ? "Message vocal" : "Envoyer"); e.dataset.mode = micro ? "micro" : "envoi";
  }
  function envoyer() {
    var ta = $("#slTexte"), t = ta.value.trim(); if (!t || envoi || !cour) return;
    if (edite) {
      var m0 = edite; edite = null; ta.value = ""; grandir(); barreCompose();
      appel("modifier_msg", { salon: cour, id: m0.id, texte: t }).then(function (j) { if (j.ok) { m0.texte = t; m0.modifie = true; dessine(false); } else V.toast("Ce message ne peut plus être modifié."); });
      return;
    }
    envoi = true; ta.value = ""; grandir();
    var rep = repondA; repondA = null; barreCompose();
    var tmp = { id: dernier + 0.5, texte: t, kind: "texte", moi: true, uid: monId || "moi", auteur: "Toi", at: new Date().toISOString(), envoi: true, cite: rep ? { id: rep.id, auteur: rep.ia ? "IA" : rep.auteur, texte: rep.texte } : null };
    msgs.push(tmp); dessine(true);
    if (/(^|\s)@(ia|vide ?ta ?t[eê]te)\b/i.test(t)) ecritPar("IA");
    appel("envoyer", { salon: cour, texte: t, reponse_a: rep ? rep.id : null }).then(function (j) {
      envoi = false; msgs = msgs.filter(function (m) { return m !== tmp; });
      if (!j.id) { ta.value = t; V.toast(j.error === "quota" ? "Tu as envoyé beaucoup de messages aujourd'hui." : j.error === "canal" ? "Seuls les admins publient dans ce canal." : "Message non envoyé, réessaie."); dessine(false); return; }
      charge(false);
    }).catch(function () { envoi = false; msgs = msgs.filter(function (m) { return m !== tmp; }); ta.value = t; dessine(false); V.toast("Pas de connexion."); });
  }
  function grandir() { var ta = $("#slTexte"); ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 140) + "px"; boutonEnvoi(); }
  var dernierEcrit = 0;
  function jEcris() { var n = Date.now(); if (n - dernierEcrit > 3500 && cour) { dernierEcrit = n; appel("ecrit", { salon: cour }); } }

  /* ---------- photos, fichiers, vocaux ---------- */
  function enB64(blob) { return new Promise(function (ok, ko) { var r = new FileReader(); r.onload = function () { ok(String(r.result).split(",")[1]); }; r.onerror = ko; r.readAsDataURL(blob); }); }
  function reduire(file, max, q) {
    return new Promise(function (ok, ko) {
      var img = new Image(), u = URL.createObjectURL(file);
      img.onload = function () {
        var k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas");
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
        c.toBlob(function (b) { b ? ok({ blob: b, l: c.width, h: c.height }) : ko(); }, "image/jpeg", q || 0.82);
      };
      img.onerror = function () { URL.revokeObjectURL(u); ko(); }; img.src = u;
    });
  }
  function envoiMedia(kind, blob, type, meta, texte) {
    if (!cour) return; var id = cour;
    if (blob.size > 15 * 1048576) { V.toast("Fichier trop lourd (15 Mo maximum)."); return; }
    var tmp = { id: dernier + 0.5, texte: kind === "fichier" ? meta.nom : "", kind: "texte", moi: true, uid: monId || "moi", auteur: "Toi", at: new Date().toISOString(), envoi: true };
    tmp.texte = (kind === "photo" ? "📷 Envoi de la photo..." : kind === "vocal" ? "🎤 Envoi du vocal..." : "📎 Envoi de " + meta.nom + "...");
    msgs.push(tmp); dessine(true);
    var rep = repondA; repondA = null; barreCompose();
    enB64(blob).then(function (d) { return appel("upload", { salon: id, data: d, type: type.split(";")[0], nom: meta.nom || "" }); }).then(function (u) {
      if (!u.url) throw new Error(u.error || "upload");
      return appel("envoyer", { salon: id, kind: kind, url: u.url, meta: meta, texte: texte || (kind === "fichier" ? meta.nom : ""), reponse_a: rep ? rep.id : null });
    }).then(function (j) { msgs = msgs.filter(function (m) { return m !== tmp; }); if (!j.id) throw new Error(j.error); charge(false); })
      .catch(function (e) { msgs = msgs.filter(function (m) { return m !== tmp; }); dessine(false); V.toast(String(e && e.message) === "quota" ? "Trop d'envois aujourd'hui." : "Envoi impossible, réessaie."); });
  }
  function fichiers(list) {
    Array.prototype.slice.call(list || []).slice(0, 10).forEach(function (f) {
      if (/^image\/(jpeg|png|webp|heic|heif)/.test(f.type) || /\.(heic|heif)$/i.test(f.name)) {
        reduire(f, 1600, 0.82).then(function (r) { envoiMedia("photo", r.blob, "image/jpeg", { l: r.l, h: r.h, taille: r.blob.size }); })
          .catch(function () { envoiMedia("fichier", f, f.type || "application/octet-stream", { nom: f.name, taille: f.size }); });
      } else if (f.type === "image/gif") envoiMedia("photo", f, "image/gif", { taille: f.size });
      else envoiMedia("fichier", f, f.type || "application/octet-stream", { nom: f.name, taille: f.size });
    });
  }
  var rec = null, recMorceaux = [], recDebut = 0, recTimer = null, recAnnule = false;
  function vocal() {
    if (rec) { rec.stop(); return; }
    if (!navigator.mediaDevices || !window.MediaRecorder) { V.toast("Ton navigateur ne sait pas enregistrer de vocal."); return; }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (flux) {
      var type = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"].filter(function (t) { return MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t); })[0];
      rec = type ? new MediaRecorder(flux, { mimeType: type }) : new MediaRecorder(flux); recMorceaux = []; recAnnule = false; recDebut = Date.now();
      rec.ondataavailable = function (e) { if (e.data && e.data.size) recMorceaux.push(e.data); };
      rec.onstop = function () {
        flux.getTracks().forEach(function (t) { t.stop(); });
        var d = (Date.now() - recDebut) / 1000, t = rec.mimeType || type || "audio/webm"; rec = null; clearInterval(recTimer);
        $("#slRec").hidden = true; $("#slCompose").classList.remove("rec");
        if (recAnnule || d < 0.8) { if (!recAnnule) V.toast("Garde le micro un peu plus longtemps."); return; }
        envoiMedia("vocal", new Blob(recMorceaux, { type: t }), t, { duree: Math.round(d) });
      };
      rec.start(); $("#slRec").hidden = false; $("#slCompose").classList.add("rec");
      var el = $("#slRecT"); el.textContent = "0:00";
      recTimer = setInterval(function () { var s = Math.floor((Date.now() - recDebut) / 1000); el.textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); if (s >= 300) rec && rec.stop(); }, 500);
    }).catch(function () { V.toast("Autorise le micro pour envoyer un vocal."); });
  }

  /* ---------- menu d'un message ---------- */
  function menuMsg(id) {
    var m = msgDe(id); if (!m || m.envoi || m.sys) return;
    var s = info.salon, peutEp = s.type === "duo" || s.role === "admin", peutRep = s.type !== "canal" || s.role === "admin";
    var p = $("#slMenu");
    p.innerHTML = '<div class="mm-bg" data-mmx></div><div class="mm"><div class="mm-r">' + REACS.map(function (e) { return '<button type="button" data-mr="' + e + '"' + (m.mareac === e ? ' class="on"' : "") + ">" + e + "</button>"; }).join("") + "</div>" +
      (!m.supprime && peutRep ? '<button type="button" data-ma="rep">↩️ Répondre</button>' : "") +
      (!m.supprime && m.texte ? '<button type="button" data-ma="copie">📋 Copier</button>' : "") +
      (m.moi && m.kind === "texte" && !m.supprime && Date.now() - new Date(m.at) < 1728e5 ? '<button type="button" data-ma="modif">✏️ Modifier</button>' : "") +
      (peutEp && !m.supprime ? '<button type="button" data-ma="ep">📌 ' + (s.epingle && s.epingle.id === m.id ? "Désépingler" : "Épingler") + "</button>" : "") +
      (m.moi && !m.supprime ? '<button type="button" data-ma="sup" class="rouge">🗑️ Supprimer pour tout le monde</button>' : "") +
      (!m.moi && !m.ia ? '<button type="button" data-ma="sig" class="rouge">⚠️ Signaler</button>' : "") + "</div>";
    p.dataset.id = id; p.hidden = false;
  }
  function actionMsg(a, id) {
    var m = msgDe(id), p = $("#slMenu"); p.hidden = true; if (!m) return;
    if (a === "rep") { repondA = m; edite = null; barreCompose(); $("#slTexte").focus(); }
    else if (a === "copie") { (navigator.clipboard ? navigator.clipboard.writeText(m.texte) : Promise.reject()).then(function () { V.toast("Copié."); }).catch(function () {}); }
    else if (a === "modif") { edite = m; repondA = null; $("#slTexte").value = m.texte; grandir(); barreCompose(); $("#slTexte").focus(); }
    else if (a === "ep") { var off = info.salon.epingle && info.salon.epingle.id === m.id; appel("epingler", { salon: cour, id: off ? null : m.id }).then(function () { V.toast(off ? "Message désépinglé." : "Message épinglé en haut."); charge(true, false, true); }); }
    else if (a === "sup") { appel("supprimer_msg", { salon: cour, id: id }).then(function () { m.supprime = true; dessine(false); }); }
    else if (a === "sig") { appel("signaler", { salon: cour, id: id, motif: "signalé depuis l'appli" }).then(function () { V.toast("Message signalé. Merci."); }); }
  }
  function reagir(id, e) {
    var m = msgDe(id); if (!m) return; var off = m.mareac === e;
    m.reac = m.reac || {}; if (m.mareac) { m.reac[m.mareac]--; if (m.reac[m.mareac] <= 0) delete m.reac[m.mareac]; }
    if (!off) { m.reac[e] = (m.reac[e] || 0) + 1; m.mareac = e; } else m.mareac = null;
    dessine(false); appel("react", { salon: cour, id: id, emoji: off ? null : e });
  }

  /* ---------- infos, invitation, membres, profils ---------- */
  function lienInvite() { if (!info) return ""; var s = info.salon; return s.handle ? LIENS + "/@" + s.handle : s.invite ? LIENS + "/i/" + s.invite : ""; }
  function partager(o) {
    // o : { titre, texte, lien, image, p (panneau) }
    var p = o.p || $("#slPanneau"), l = o.lien, t = o.texte, tl = encodeURIComponent(t + " " + l), u = encodeURIComponent(l), mobile = /iPhone|iPad|Android/.test(navigator.userAgent);
    var R = [
      ["WhatsApp", "#25D366", "💬", "https://wa.me/?text=" + tl],
      mobile ? ["Messenger", "#0084FF", "⚡", "fb-messenger://share/?link=" + u] : ["Facebook", "#1877F2", "f", "https://www.facebook.com/sharer/sharer.php?u=" + u],
      ["Telegram", "#229ED9", "✈️", "https://t.me/share/url?url=" + u + "&text=" + encodeURIComponent(t)],
      ["SMS", "#34C759", "✉️", "sms:" + (/iPhone|iPad/.test(navigator.userAgent) ? "&" : "?") + "body=" + tl],
      mobile ? ["Facebook", "#1877F2", "f", "https://www.facebook.com/sharer/sharer.php?u=" + u] : ["Messenger", "#0084FF", "⚡", "https://www.messenger.com/"],
      ["X", "#111", "𝕏", "https://twitter.com/intent/tweet?text=" + encodeURIComponent(t) + "&url=" + u],
      ["E-mail", "#5B4BC4", "@", "mailto:?subject=" + encodeURIComponent(o.titre) + "&body=" + tl]
    ];
    p.innerHTML = '<div class="sl-inv"><p class="ot">' + esc(o.titre) + '</p><div class="pt-carte"><img src="' + esc(o.image) + '" alt="Aperçu du lien" loading="lazy"><p>' + esc(l) + '</p></div><div class="pt-grille">' +
      R.map(function (x) { return '<a href="' + esc(x[3]) + '" target="_blank" rel="noopener"><i style="background:' + x[1] + '">' + x[2] + "</i>" + x[0] + "</a>"; }).join("") +
      '<button type="button" id="ptPlus"><i style="background:#8E8AA3">⋯</i>Plus</button></div><button type="button" class="btn ghost" id="ptCopie">Copier le lien</button><button type="button" class="lien" data-pfx>Fermer</button></div>';
    p.hidden = false; window.scrollTo({ top: 0 });
    $("#ptPlus", p).onclick = function () { if (navigator.share) navigator.share({ title: o.titre, text: t, url: l }).catch(function () {}); else $("#ptCopie", p).click(); };
    $("#ptCopie", p).onclick = function () { (navigator.clipboard ? navigator.clipboard.writeText(l) : Promise.reject()).then(function () { V.toast("Lien copié."); }).catch(function () { V.toast(l); }); };
  }
  function inviter() {
    var l = lienInvite(); if (!l) return;
    var s = info.salon, moiN = pseudo || "moi";
    var t = s.type === "duo" ? "👋 Rejoins-moi sur Vide ta tête pour discuter !" : s.type === "canal" ? "📣 Abonne-toi à mon canal « " + s.nom + " » sur Vide ta tête" : "👥 Rejoins notre groupe « " + s.nom + " » sur Vide ta tête";
    partager({ titre: s.type === "duo" ? "Invite ton ami" : s.type === "canal" ? "Partage ton canal" : "Invite tes amis dans le groupe", texte: t, lien: l, image: LIENS + "/og/" + (s.handle ? "@" + s.handle : "i/" + s.invite) + ".png?v=" + encodeURIComponent((s.nom || moiN) + (s.avatar || "").slice(-12)) });
  }
  function partagerMoi(h, nom) {
    partager({ p: $("#pfPart"), titre: "Partage ton lien perso", texte: "👋 Discute avec moi sur Vide ta tête", lien: LIENS + "/@" + h, image: LIENS + "/og/@" + h + ".png?v=" + Date.now().toString(36).slice(0, 6) });
  }
  function infos() {
    if (!info) return;
    var s = info.salon, adm = s.role === "admin", p = $("#slPanneau"), groupe = s.type !== "duo";
    if (!groupe) { var o = autreDuo(); if (o) { profil(o.id); return; } inviter(); return; }
    p.innerHTML = '<div class="sl-inv"><div class="pf-tete">' + av(s.nom, s.avatar, s.type, "grand") + '<p class="ot">' + esc(s.nom) + "</p>" + (s.public && s.handle ? '<p class="ap">@' + esc(s.handle) + "</p>" : "") + "</div>" + (s.description ? '<p class="ap">' + esc(s.description) + "</p>" : "") +
      (adm ? '<details class="pf-reg"><summary>Modifier ' + (s.type === "canal" ? "le canal" : "le groupe") + '</summary><label class="cv-f"><span>Photo</span><input type="file" accept="image/*" id="slPhoto"></label><label class="cv-f"><span>Nom</span><input id="slRen" maxlength="60" value="' + esc(s.nom || "") + '"></label><label class="cv-f"><span>Description</span><textarea id="slDesc" rows="2" maxlength="300">' + esc(s.description || "") + '</textarea></label>' +
        '<label class="cv-f"><span>Lien perso (@nom)</span><span class="pf-at"><b>@</b><input id="slHandle" maxlength="30" placeholder="recettes_rapides" value="' + esc(s.handle || "") + '" autocapitalize="off" autocorrect="off" spellcheck="false"></span></label><p class="ap petit">Avec un @nom, ' + (s.type === "canal" ? "ton canal est public : tout le monde peut le trouver et s'abonner." : "ton groupe est public : tout le monde peut le trouver et le rejoindre.") + " Laisse vide pour le garder privé.</p>" +
        '<button type="button" class="btn main petit" id="slRenOk">Enregistrer</button><button type="button" class="lien" id="slNouvLien">Créer un nouveau lien d\'invitation (l\'ancien ne marchera plus)</button></details>' : "") +
      (s.invite ? '<button type="button" class="btn main" id="slInv">' + (s.handle ? "Partager le lien @" + esc(s.handle) : "Inviter avec un lien") + "</button>" : "") +
      '<p class="lab">' + (s.type === "canal" ? "Abonnés" : "Membres") + " (" + info.membres.length + ')</p><ul class="sl-mb">' + info.membres.map(function (m) {
        return '<li><button type="button" class="pf-l" data-prof="' + esc(m.id) + '">' + av(m.nom, m.avatar, null, "petit") + "<span><b>" + esc(m.nom) + (m.moi ? " (toi)" : "") + "</b>" + (m.statut ? "<small>" + esc(m.statut) + "</small>" : "") + "</span></button>" + (m.role === "admin" ? '<small class="adm">admin</small>' : "") +
          (!m.moi && adm ? '<span class="sl-act"><button type="button" class="lien" data-admin="' + m.id + '" data-oui="' + (m.role === "admin" ? "0" : "1") + '">' + (m.role === "admin" ? "Retirer admin" : "Admin") + '</button><button type="button" class="lien" data-retirer="' + m.id + '">Retirer</button></span>' : "") + "</li>";
      }).join("") + '</ul><button type="button" class="lien rouge" id="slQuitter">Quitter ' + (s.type === "canal" ? "le canal" : "le groupe") + '</button><button type="button" class="lien" id="slFermeP">Fermer</button></div>';
    p.hidden = false; window.scrollTo({ top: 0 });
    $("#slFermeP").onclick = function () { p.hidden = true; };
    if ($("#slInv")) $("#slInv").onclick = inviter;
    if ($("#slRenOk")) $("#slRenOk").onclick = function () {
      var n = $("#slRen").value.trim(); if (!n) return;
      var f = $("#slPhoto").files[0], go = function (b64) {
        appel("modifier", { salon: cour, nom: n, description: $("#slDesc").value, handle: $("#slHandle").value, avatar: b64 }).then(function (j) {
          if (j.error === "handle") { V.toast("@nom : 4 à 30 caractères, lettres sans accent, chiffres ou _."); return; } if (j.error === "pris") { V.toast("Ce @nom est déjà pris."); return; }
          V.toast("Enregistré."); p.hidden = true; charge(true, false, true);
        });
      };
      if (f) reduire(f, 512, 0.85).then(function (r) { return enB64(r.blob); }).then(go).catch(function () { go(undefined); }); else go(undefined);
    };
    if ($("#slNouvLien")) $("#slNouvLien").onclick = function () { appel("modifier", { salon: cour, nouveau_lien: true }).then(function () { V.toast("Nouveau lien créé."); charge(true, false, true); setTimeout(inviter, 600); }); };
  }
  function profil(uid) {
    var p = $("#slPanneau"), dansSalon = V.cur() === "salon";
    if (!dansSalon) { if (V.cur() !== "messages") V.go("messages"); p = $("#pfAutre2"); }
    p.innerHTML = '<p class="sl-charge">Chargement...</p>'; p.hidden = false; window.scrollTo({ top: 0 });
    appel("profil_de", { user: uid }).then(function (j) {
      if (!j.id) { p.innerHTML = '<p class="sl-vide">Profil introuvable.</p>'; return; }
      if (j.moi) { p.hidden = true; V.go("profil"); return; }
      var v = vu(j.vu);
      p.innerHTML = '<div class="sl-inv pf"><div class="pf-tete">' + av(j.nom, j.avatar, null, "grand") + '<p class="ot">' + esc(j.nom) + "</p>" + (j.handle ? '<p class="ap">@' + esc(j.handle) + "</p>" : "") + (j.statut ? '<p class="pf-st">' + esc(j.statut) + "</p>" : "") + (v ? '<p class="ap">' + esc(v) + "</p>" : "") + "</div>" +
        (j.bio ? '<p class="lab">À propos</p><p class="pf-bio">' + esc(j.bio) + "</p>" : "") +
        (!(info && info.salon.type === "duo" && dansSalon) ? '<button type="button" class="btn main" data-duo="' + esc(j.id) + '">💬 Envoyer un message</button>' : "") +
        (info && info.salon.type === "duo" && dansSalon ? '<button type="button" class="btn ghost" id="slInv2">Lien de la conversation</button><button type="button" class="lien rouge" id="slQuitter">Supprimer la conversation de ma liste</button>' : "") +
        '<button type="button" class="lien rouge" data-bloquer="' + esc(j.id) + '">Bloquer ' + esc(j.nom) + '</button><button type="button" class="lien" data-pfx>Fermer</button></div>';
      if ($("#slInv2")) $("#slInv2").onclick = inviter;
    });
  }

  /* ---------- mon profil (page) ---------- */
  function vueProfil() {
    var z = $("#pfZone"); if (!z) return;
    if (!V.S.tok) { z.innerHTML = '<div class="msg-vide"><p><b>Crée ton compte</b></p><p>Pour avoir un profil et discuter avec tes amis.</p><button type="button" class="btn main" data-go="moi">Créer mon compte gratuit</button></div>'; return; }
    z.innerHTML = '<p class="sl-charge">Chargement...</p>';
    appel("profil").then(function (j) {
      if (j._s === 401) { z.innerHTML = '<p class="sl-vide">Reconnecte-toi.</p>'; return; }
      var st = j.statut || "";
      z.innerHTML = '<div class="pf-tete">' + av(j.pseudo || "?", j.avatar, null, "grand") + '<label class="btn ghost petit pf-ph">📷 Changer la photo<input type="file" accept="image/*" id="pfPhoto" hidden></label>' + (j.avatar ? '<button type="button" class="lien" id="pfPhotoX">Retirer la photo</button>' : "") + "</div>" +
        '<label class="cv-f"><span>Ton nom</span><input id="pfNom" maxlength="30" value="' + esc(j.pseudo || "") + '" placeholder="Ton prénom ou ton pseudo"></label>' +
        '<label class="cv-f"><span>Ton @nom (ton lien perso)</span><span class="pf-at"><b>@</b><input id="pfH" maxlength="30" value="' + esc(j.handle || "") + '" placeholder="jeremy" autocapitalize="off" autocorrect="off" spellcheck="false"></span></label><p class="pf-ok" id="pfHok">' + (j.handle ? "Ton lien : " + esc(LIENS.replace(/^https:\/\//, "")) + "/@" + esc(j.handle) : "4 à 30 caractères : lettres sans accent, chiffres ou _") + "</p>" +
        (j.handle ? '<button type="button" class="btn main" id="pfPartBtn" data-h="' + esc(j.handle) + '">🔗 Partager mon lien perso</button><div class="sl-panneau" id="pfPart" hidden></div>' : "") +
        '<p class="lab">Ton statut</p><div class="pf-chips">' + STATUTS.map(function (x) { return '<button type="button" class="chip' + (x === st ? " on" : "") + '" data-st="' + esc(x) + '">' + esc(x) + "</button>"; }).join("") + '</div><label class="cv-f"><span>Ou écris le tien</span><input id="pfSt" maxlength="80" value="' + esc(st) + '" placeholder="Exemple : 🎂 C\'est mon anniversaire"></label>' +
        '<label class="cv-f"><span>À propos de toi</span><textarea id="pfBio" rows="3" maxlength="300" placeholder="Quelques mots sur toi">' + esc(j.bio || "") + "</textarea></label>" +
        '<label class="pf-sw"><input type="checkbox" id="pfTrouv"' + (j.trouvable ? " checked" : "") + "><span>On peut me trouver avec mon nom</span></label>" +
        '<button type="button" class="btn main" id="pfOk">Enregistrer</button>' +
        '<p class="lab">Sur ton téléphone</p><div class="pf-app">' + (V.notifLigne ? V.notifLigne() : "") + '<button type="button" class="btn ghost" data-installer>📲 Installer l\'appli sur mon écran d\'accueil</button></div>';
    });
  }
  function enregistrerProfil() {
    var nom = $("#pfNom").value.trim(); if (nom.length < 2) { V.toast("Ton nom : au moins 2 lettres."); return; }
    appel("profil_set", { pseudo: nom, handle: $("#pfH").value, statut: $("#pfSt").value, bio: $("#pfBio").value, trouvable: $("#pfTrouv").checked }).then(function (j) {
      if (j.ok) { pseudo = j.pseudo; V.toast("Profil enregistré."); chargeListe(); vueProfil(); }
      else V.toast(j.error === "pris" ? "Ce @nom est déjà pris, choisis-en un autre." : j.error === "handle" ? "@nom : 4 à 30 caractères, lettres sans accent, chiffres ou _." : "Enregistrement impossible.");
    });
  }

  /* ---------- clics ---------- */
  var conf = {};
  document.addEventListener("click", function (e) {
    var b, t = e.target;
    if ((b = t.closest("[data-salon]"))) { ouvrir(b.dataset.salon); return; }
    if ((b = t.closest("[data-duo]"))) { duoAvec(b.dataset.duo); return; }
    if ((b = t.closest("[data-public]"))) { invitation(b.dataset.public); return; }
    if ((b = t.closest("[data-onglet]"))) { if (b.dataset.onglet === "ia") { V.go("assistant"); return; } onglet = b.dataset.onglet; vueListe(); window.scrollTo({ top: 0 }); return; }
    if (t.closest("#msgNouvBtn")) { if (!V.S.tok) { V.go("moi"); V.toast("Crée ton compte pour discuter avec tes amis."); return; } feuilleNouv($("#msgNouv").hidden); if (!$("#msgNouv").hidden) $("#nouvQui").focus(); return; }
    if (t.closest("#msgMoi")) { if (!V.S.tok) { V.go("moi"); return; } V.go("profil"); return; }
    if ((b = t.closest("[data-nouv]"))) { var ty = b.dataset.nouv; if (ty === "duo") creer("duo"); else { $("#nouvForm").hidden = false; $("#nouvForm").dataset.type = ty; $("#nouvDesc").hidden = ty !== "canal"; $("#nouvNom").placeholder = ty === "canal" ? "Nom du canal" : "Nom du groupe"; $("#nouvNom").focus(); } return; }
    if (t.id === "nouvOk") { creer($("#nouvForm").dataset.type); return; }
    if (t.id === "psOk") { var ps = ($("#psIn").value || "").trim(); if (ps.length < 2) { V.toast("Au moins 2 lettres."); return; } appel("profil_set", { pseudo: ps }).then(function (j) { if (j.pseudo) { pseudo = j.pseudo; chargeListe(); vueListe(); } }); return; }
    if ((b = t.closest("#slEnvoi"))) { if (b.dataset.mode === "micro") vocal(); else envoyer(); return; }
    if (t.closest("#slRecX")) { recAnnule = true; if (rec) rec.stop(); return; }
    if (t.closest("#slRecOk")) { if (rec) rec.stop(); return; }
    if (t.closest("#slJoint")) { $("#slFichier").click(); return; }
    if (t.id === "slIa") { var ta = $("#slTexte"); if (!/@IA/i.test(ta.value)) ta.value = "@IA " + ta.value; ta.focus(); grandir(); return; }
    if (t.closest("#slInfos") || t.closest("#slTitreB")) { infos(); return; }
    if (t.closest("#slRepX")) { repondA = null; if (edite) { edite = null; $("#slTexte").value = ""; grandir(); } barreCompose(); return; }
    if (t.id === "slPlus") { anciens(); return; }
    if ((b = t.closest("#slEp"))) { var el = document.querySelector('[data-m="' + b.dataset.id + '"]'); if (el) { el.scrollIntoView({ block: "center", behavior: "smooth" }); el.classList.add("flash"); setTimeout(function () { el.classList.remove("flash"); }, 1500); } else V.toast("Message plus ancien : remonte la conversation."); return; }
    if ((b = t.closest("[data-va]"))) { var el2 = document.querySelector('[data-m="' + b.dataset.va + '"]'); if (el2) { el2.scrollIntoView({ block: "center", behavior: "smooth" }); el2.classList.add("flash"); setTimeout(function () { el2.classList.remove("flash"); }, 1500); } return; }
    if ((b = t.closest("[data-rc]"))) { reagir(+b.dataset.rc, b.dataset.e); return; }
    if (t.closest("[data-mmx]")) { $("#slMenu").hidden = true; return; }
    if ((b = t.closest("[data-mr]"))) { var idm = +$("#slMenu").dataset.id; $("#slMenu").hidden = true; reagir(idm, b.dataset.mr); return; }
    if ((b = t.closest("[data-ma]"))) { actionMsg(b.dataset.ma, +$("#slMenu").dataset.id); return; }
    if ((b = t.closest("[data-zoom]"))) { var z = $("#slZoom"); z.innerHTML = '<img src="' + esc(b.src) + '" alt=""><a class="btn ghost petit" href="' + esc(b.src) + '" target="_blank" rel="noopener" download>Télécharger</a>'; z.hidden = false; return; }
    if (t.closest("#slZoom")) { if (!t.closest("a")) $("#slZoom").hidden = true; return; }
    if ((b = t.closest("[data-prof]"))) { profil(b.dataset.prof); return; }
    if (t.closest("[data-pfx]")) { t.closest(".sl-panneau, .pf-autre").hidden = true; return; }
    if ((b = t.closest("[data-bloquer]"))) { var u = b.dataset.bloquer; if (conf.b !== u) { conf.b = u; b.textContent = "Touche encore pour bloquer"; return; } appel("bloquer", { salon: cour, user: u }).then(function () { V.toast("Personne bloquée : tu ne vois plus ses messages."); $("#slPanneau").hidden = true; if (cour) charge(true); }); return; }
    if ((b = t.closest("[data-retirer]"))) { appel("retirer", { salon: cour, user: b.dataset.retirer }).then(function () { V.toast("Retiré."); charge(true, false, true); setTimeout(infos, 500); }); return; }
    if ((b = t.closest("[data-admin]"))) { appel("admin", { salon: cour, user: b.dataset.admin, oui: b.dataset.oui === "1" }).then(function () { charge(true, false, true); setTimeout(infos, 500); }); return; }
    if (t.id === "slQuitter") { if (conf.q !== cour) { conf.q = cour; t.textContent = "Touche encore pour confirmer"; return; } appel("quitter", { salon: cour }).then(function () { $("#slPanneau").hidden = true; V.go("messages"); V.toast("Conversation quittée."); }); return; }
    if ((b = t.closest("[data-st]"))) { $("#pfSt").value = b.dataset.st; document.querySelectorAll("[data-st]").forEach(function (x) { x.classList.toggle("on", x === b); }); return; }
    if (t.id === "pfOk") { enregistrerProfil(); return; }
    if (t.id === "pfPartBtn") { partagerMoi(t.dataset.h); return; }
    if (t.id === "pfPhotoX") { appel("profil_set", { avatar: null }).then(function () { V.toast("Photo retirée."); vueProfil(); chargeListe(); }); return; }
    // un toucher sur un message ouvre son menu (réactions, répondre...)
    if ((b = t.closest(".bl .bt")) && !t.closest("a, audio, img, .cite, button")) { menuMsg(+b.parentNode.dataset.m); return; }
  });
  document.addEventListener("change", function (e) {
    if (e.target.id === "slFichier") { fichiers(e.target.files); e.target.value = ""; }
    if (e.target.id === "pfPhoto" && e.target.files[0]) {
      reduire(e.target.files[0], 400, 0.85).then(function (r) { return enB64(r.blob); }).then(function (d) { return appel("profil_set", { avatar: d }); })
        .then(function (j) { if (j.ok) { V.toast("Photo enregistrée."); vueProfil(); chargeListe(); } else V.toast("Photo impossible à enregistrer."); }).catch(function () { V.toast("Photo impossible à lire."); });
    }
  });
  document.addEventListener("input", function (e) {
    if (e.target.id === "slTexte") { grandir(); if (e.target.value.trim()) jEcris(); }
    if (e.target.id === "msgCherche") chercher(e.target.value);
    if (e.target.id === "pfH" || e.target.id === "nouvH" || e.target.id === "slHandle") {
      var v = e.target.value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\s-]+/g, "_").replace(/[^a-z0-9_]/g, "").slice(0, 30);
      if (v !== e.target.value) e.target.value = v;
      var ok = $("#pfHok"); if (e.target.id === "pfH" && ok) { ok.className = "pf-ok " + (v.length >= 4 ? "bon" : v ? "mal" : ""); ok.textContent = v ? (v.length >= 4 ? "Ton lien : " + LIENS.replace(/^https:\/\//, "") + "/@" + v : "Encore " + (4 - v.length) + " caractère" + (4 - v.length > 1 ? "s" : "")) : "Sans @nom, on te trouve seulement par ton nom."; }
    }
    if (e.target.id === "nouvQui") {
      var q = e.target.value.trim(), z = $("#nouvRes");
      if (q.length < 2) { z.innerHTML = ""; return; }
      clearTimeout(tCh); tCh = setTimeout(function () { appel("chercher", { q: q }).then(function (j) {
        if (e.target.value.trim() !== q) return;
        z.innerHTML = (j.gens || []).length ? j.gens.map(function (g) { return '<button type="button" class="conv" data-duo="' + esc(g.id) + '">' + av(g.nom, g.avatar) + '<span class="ct"><b>' + esc(g.nom) + "</b><small>" + esc(g.statut || "Envoyer un message") + "</small></span></button>"; }).join("") : '<p class="ap">Personne avec ce nom. Tu peux lui envoyer un lien d\'invitation (bouton juste en dessous).</p>';
      }); }, 350);
    }
  });
  document.addEventListener("keydown", function (e) { if (e.target.id === "slTexte" && e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer:fine)").matches) { e.preventDefault(); envoyer(); } });
  document.addEventListener("paste", function (e) { if (V.cur() === "salon" && e.clipboardData && e.clipboardData.files && e.clipboardData.files.length) { e.preventDefault(); fichiers(e.clipboardData.files); } });
  // appui long sur ordinateur : clic droit
  document.addEventListener("contextmenu", function (e) { var b = e.target.closest(".bl .bt"); if (b && V.cur() === "salon") { e.preventDefault(); menuMsg(+b.parentNode.dataset.m); } });
  document.addEventListener("visibilitychange", function () { if (!document.hidden) { if (V.cur() === "salon" && cour) charge(false); else chargeListe(); } });

  /* ---------- lien d'invitation : #i=CODE, notification : #s=ID ---------- */
  var KI = "vtt.invite";
  function invitation(code) {
    V.go("invite");
    var z = $("#invZone"); z.innerHTML = '<p class="sl-charge">Chargement...</p>';
    appel("apercu", { code: code }).then(function (j) {
      if (!j.salon) { z.innerHTML = '<div class="msg-vide"><p><b>Ce lien n\'est plus valable</b></p><p>Demande un nouveau lien à la personne qui t\'a invité.</p><button type="button" class="btn main" data-go="messages">Aller à mes messages</button></div>'; return; }
      var s = j.salon;
      z.innerHTML = '<div class="msg-vide inv-carte">' + av(s.nom || s.par || code, s.avatar, s.type === "duo" ? null : s.type, "grand") + "<p><b>" + esc(s.par || "Quelqu'un") + (s.type === "duo" ? " veut discuter avec toi" : s.type === "canal" ? " t'invite à suivre le canal" : " t'invite dans le groupe") + "</b></p>" + (s.type !== "duo" ? '<p class="inv-nom">' + esc(s.nom) + "</p>" : "") + (s.description ? "<p>" + esc(s.description) + "</p>" : "") + (s.type !== "duo" ? "<p>" + s.membres + (s.type === "canal" ? " abonné" : " membre") + (s.membres > 1 ? "s" : "") + "</p>" : "") +
        '<button type="button" class="btn main" id="invOk">' + (V.S.tok ? (s.type === "canal" ? "S'abonner" : "Rejoindre") : "Créer mon compte et rejoindre") + '</button><p class="ap">Vide ta tête : la messagerie avec une IA qui t\'aide au quotidien. Gratuit.</p></div>';
      $("#invOk").onclick = function () {
        if (!V.S.tok) { try { localStorage.setItem(KI, code); } catch (e) {} V.go("moi"); V.toast("Entre ton e-mail : tu rejoins la conversation juste après."); return; }
        rejoindre(code);
      };
    });
  }
  function rejoindre(code) {
    appel("rejoindre", { code: code }).then(function (j) {
      try { localStorage.removeItem(KI); } catch (e) {}
      if (j.id) { history.replaceState(null, "", "#messages"); chargeListe(); ouvrir(j.id); }
      else V.toast(j.error === "plein" ? "Cette conversation à deux est déjà complète." : "Impossible de rejoindre.");
    });
  }
  var KH = "vtt.lienH";
  function lienH(h) {
    V.go("invite");
    var z = $("#invZone"); z.innerHTML = '<p class="sl-charge">Chargement...</p>';
    appel("lien", { h: h }).then(function (j) {
      if (!j.type) { z.innerHTML = '<div class="msg-vide"><p><b>Ce lien n\'existe pas</b></p><p>Vérifie le @nom ou demande un nouveau lien.</p><button type="button" class="btn main" data-go="messages">Aller à mes messages</button></div>'; return; }
      var user = j.type === "user";
      z.innerHTML = '<div class="msg-vide inv-carte">' + av(j.nom, j.avatar, user ? null : j.type, "grand") + '<p class="inv-nom">' + esc(j.nom) + '</p><p>@' + esc(h) + "</p>" + (user && j.statut ? '<p class="pf-st">' + esc(j.statut) + "</p>" : "") + ((user ? j.bio : j.description) ? "<p>" + esc(user ? j.bio : j.description) + "</p>" : "") + (!user ? "<p>" + j.membres + (j.type === "canal" ? " abonné" : " membre") + (j.membres > 1 ? "s" : "") + "</p>" : "") +
        '<button type="button" class="btn main" id="invOk">' + (!V.S.tok ? "Créer mon compte et " + (user ? "discuter" : "rejoindre") : user ? "💬 Discuter avec " + esc(j.nom) : j.type === "canal" ? "S'abonner" : "Rejoindre le groupe") + '</button><p class="ap">Vide ta tête : la messagerie avec une IA qui t\'aide au quotidien. Gratuit.</p></div>';
      $("#invOk").onclick = function () {
        if (!V.S.tok) { try { localStorage.setItem(KH, h); } catch (e) {} V.go("moi"); V.toast("Entre ton e-mail : tu arrives dans la conversation juste après."); return; }
        allerH(h, user);
      };
    });
  }
  function allerH(h, user) {
    try { localStorage.removeItem(KH); } catch (e) {}
    if (user) appel("duo_avec", { h: h }).then(function (j) { if (j.id) { history.replaceState(null, "", "#messages"); chargeListe(); ouvrir(j.id); } else V.toast(j.error === "absent" ? "C'est ton propre lien 🙂" : "Impossible d'ouvrir la conversation."); });
    else appel("rejoindre", { h: h }).then(function (j) { if (j.id) { history.replaceState(null, "", "#messages"); chargeListe(); ouvrir(j.id); } else V.toast("Impossible de rejoindre."); });
  }
  function lienHash() {
    var hh = location.hash.match(/^#@([a-z0-9_]{4,30})$/i); if (hh) { lienH(hh[1].toLowerCase()); return true; }
    var m = location.hash.match(/^#i=([a-z0-9]{6,12})$/); if (m) { invitation(m[1]); return true; }
    var s = location.hash.match(/^#s=(s[a-z0-9]{6,20})$/); if (s && V.S.tok) { history.replaceState(null, "", "#messages"); ouvrir(s[1]); return true; }
    return false;
  }
  window.addEventListener("hashchange", lienHash);
  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener("message", function (e) {
    var d = e.data || {}; if (d.vtt === "ouvre" && d.salon) ouvrir(d.salon);
    if (d.vtt === "push") { if (V.cur() === "salon" && cour === d.salon) charge(false); else { chargeListe(); if (d.titre) V.toast(d.titre + " : " + (d.corps || "").slice(0, 60)); } }
  });

  V.messagesVue = function () { feuilleNouv(false); vueListe(); chargeListe(); clearInterval(tListe); tListe = setInterval(function () { if (!document.hidden) chargeListe(); }, rtOk ? 60000 : 15000); };
  V.profilVue = vueProfil;
  V.chatSalon = function () { return V.cur() === "salon" ? cour : null; };
  V.apresConnexion = function () {
    pseudo = null; chargeListe(); if (V.notifSilence) V.notifSilence();
    var c = null, h = null; try { c = localStorage.getItem(KI); h = localStorage.getItem(KH); } catch (e) {}
    if (c) rejoindre(c); else if (h) appel("lien", { h: h }).then(function (j) { if (j.type) allerH(h, j.type === "user"); });
  };
  // quand on quitte une conversation, on arrête d'écouter ce salon
  V.quitteVue = function (v) { if (v !== "salon" && cour) { rtSalonOff(); clearInterval(tPoll); cour = null; if (rec) { recAnnule = true; rec.stop(); } } };
  setInterval(function () { if (V.S.tok && !document.hidden && V.cur() !== "messages") chargeListe(); }, 45000);
  if (!lienHash()) { if (V.cur() === "messages") V.messagesVue(); else chargeListe(); }
})();
