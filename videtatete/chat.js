/* Vide ta tête - messagerie : la conversation privée avec l'IA en premier, puis les conversations avec les amis,
   les groupes et les canaux. Invitation par lien. L'IA répond quand on écrit @IA. Fonction serveur vtt-chat. */
(function () {
  "use strict";
  var V = window.VTT, API = "https://txvrlvcxfnylnrpdrxtt.supabase.co/functions/v1/vtt-chat";
  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function txt(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>').replace(/(^|\s)(@IA)\b/gi, '$1<span class="ment">$2</span>').replace(/\n/g, "<br>"); }
  function appel(a, b) {
    b = b || {}; b.a = a; if (V.S.tok) b.t = V.S.tok;
    return fetch(API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._s = r.status; return j; }); });
  }
  function quand(iso) {
    var d = new Date(iso), n = new Date(), h = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    if (d.toDateString() === n.toDateString()) return h;
    var hier = new Date(Date.now() - 864e5); if (d.toDateString() === hier.toDateString()) return "Hier";
    return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  }
  function initiale(n) { return esc((n || "?").trim().charAt(0).toUpperCase()); }
  var COUL = ["#5B4BC4", "#0F766E", "#B45309", "#9B2C2C", "#1F4E79", "#7C3AED", "#BE185D"];
  function coul(s) { var h = 0; for (var i = 0; i < (s || "").length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return COUL[h % COUL.length]; }
  var ICO = { duo: "", groupe: "👥", canal: "📣" };
  var LIEN = location.origin + location.pathname;

  /* ---------- liste des conversations (accueil) ---------- */
  var salons = [], pseudo = null, tListe = null;
  function vueListe() {
    var z = $("#msgListe"); if (!z) return;
    var ia = '<button type="button" class="conv conv-ia" data-go="assistant"><span class="av ia"><img src="logo-96.png" alt=""></span><span class="ct"><b>Vide ta tête <em>IA</em></b><small>Ton assistant perso : demande-lui tout</small></span></button>';
    if (!V.S.tok) {
      z.innerHTML = ia + '<div class="msg-vide"><p><b>Discute avec tes amis</b></p><p>Conversations à deux, groupes et canaux, avec l\'IA que tu appelles en écrivant @IA.</p><button type="button" class="btn main" data-go="moi">Créer mon compte gratuit</button></div>';
      return;
    }
    if (pseudo === "") { z.innerHTML = ia + pseudoForm(); return; }
    z.innerHTML = ia + (salons.length ? salons.map(function (s) {
      return '<button type="button" class="conv" data-salon="' + esc(s.id) + '"><span class="av" style="background:' + coul(s.nom || s.id) + '">' + (ICO[s.type] || initiale(s.nom)) + '</span><span class="ct"><b>' + esc(s.nom || "Conversation") + "</b><small>" + (s.dernier ? esc((s.dernier.auteur === "Toi" ? "Toi : " : s.type === "duo" && s.dernier.auteur !== "IA" ? "" : s.dernier.auteur + " : ") + s.dernier.texte.replace(/\*\*/g, "")) : s.type === "canal" ? "Canal · " + s.membres + " abonné" + (s.membres > 1 ? "s" : "") : "Invite tes amis avec le lien") + '</small></span><span class="meta"><small>' + (s.last_at ? quand(s.last_at) : "") + "</small>" + (s.nonlus ? '<i class="nl">' + (s.nonlus > 99 ? "99+" : s.nonlus) + "</i>" : "") + "</span></button>";
    }).join("") : '<div class="msg-vide"><p><b>Aucune conversation pour l\'instant</b></p><p>Crée une conversation et envoie le lien à tes amis : ils te rejoignent en un clic.</p></div>');
  }
  function pseudoForm() { return '<div class="msg-vide"><p><b>Choisis ton nom</b></p><p>C\'est le nom que tes amis verront.</p><input id="psIn" class="ps-in" maxlength="30" placeholder="Ton prénom ou ton pseudo"><button type="button" class="btn main" id="psOk">C\'est parti</button></div>'; }
  function chargeListe() {
    if (!V.S.tok) { vueListe(); return; }
    appel("salons").then(function (j) {
      if (!j.salons) return;
      salons = j.salons; pseudo = j.pseudo || "";
      var n = salons.reduce(function (t, s) { return t + (s.nonlus || 0); }, 0);
      var b = $("#msgBadge"); if (b) { b.hidden = !n; b.textContent = n > 99 ? "99+" : n; }
      try { document.title = (n ? "(" + n + ") " : "") + "Vide ta tête"; } catch (e) {}
      if (V.cur() === "messages") vueListe();
    });
  }

  /* ---------- nouvelle conversation ---------- */
  function feuilleNouv(ouvre) { var f = $("#msgNouv"); if (f) f.hidden = !ouvre; }
  function creer(type) {
    var nom = "";
    if (type !== "duo") { nom = ($("#nouvNom").value || "").trim(); if (!nom) { $("#nouvNom").focus(); V.toast(type === "canal" ? "Donne un nom à ton canal." : "Donne un nom à ton groupe."); return; } }
    appel("creer", { type: type, nom: nom, description: type === "canal" ? ($("#nouvDesc").value || "") : "" }).then(function (j) {
      if (!j.id) { V.toast(j.error === "quota" ? "Trop de conversations créées aujourd'hui." : "Création impossible, réessaie."); return; }
      feuilleNouv(false); ouvrir(j.id, true);
    });
  }

  /* ---------- conversation ---------- */
  var cour = null, msgs = [], dernier = 0, tPoll = null, info = null, envoi = false;
  function ouvrir(id, partager) {
    cour = id; msgs = []; dernier = 0; info = null;
    V.go("salon");
    $("#slNom").textContent = "..."; $("#slSous").textContent = ""; $("#slFil").innerHTML = '<p class="sl-charge">Chargement...</p>';
    charge(true, partager);
    clearInterval(tPoll); tPoll = setInterval(function () { if (V.cur() === "salon" && !document.hidden) charge(false); }, 3000);
  }
  function charge(tout, partager) {
    var id = cour;
    appel("msgs", { salon: id, apres: tout ? 0 : dernier }).then(function (j) {
      if (id !== cour) return;
      if (j._s === 403) { V.toast("Tu ne fais plus partie de cette conversation."); V.go("messages"); return; }
      if (!j.salon) return;
      info = j; var s = j.salon;
      $("#slNom").textContent = s.type === "duo" ? (j.membres.filter(function (m) { return !m.moi; })[0] || {}).nom || "En attente de ton ami" : s.nom;
      $("#slSous").textContent = s.type === "duo" ? (j.membres.length > 1 ? "Conversation privée" : "Envoie le lien à ton ami") : (s.type === "canal" ? "Canal · " : "Groupe · ") + j.membres.length + " membre" + (j.membres.length > 1 ? "s" : "");
      var peut = s.type !== "canal" || s.role === "admin";
      $("#slCompose").hidden = !peut; $("#slLecture").hidden = peut;
      var nouv = j.msgs.filter(function (m) { return m.id > dernier; });
      if (tout) msgs = j.msgs; else msgs = msgs.concat(nouv);
      if (msgs.length) dernier = msgs[msgs.length - 1].id;
      if (tout || nouv.length) dessine(tout || nouv.length > 0);
      if (dernier) appel("lu", { salon: id, id: dernier });
      if (partager || (tout && j.membres.length < 2 && s.invite && !msgs.filter(function (m) { return !m.sys; }).length)) inviter();
    });
  }
  function dessine(bas) {
    var f = $("#slFil"), prev = null, h = "";
    if (!msgs.length) h = '<p class="sl-vide">' + (info && info.salon.type === "canal" ? "Publie le premier message de ton canal." : "Écris le premier message. Écris @IA pour faire intervenir l'IA.") + "</p>";
    msgs.forEach(function (m) {
      if (m.sys) { h += '<p class="sl-sys">' + esc(m.texte.replace(/^👋 /, "")) + "</p>"; prev = null; return; }
      var suite = prev && prev.uid === m.uid && prev.ia === m.ia && (new Date(m.at) - new Date(prev.at)) < 300000;
      var cl = m.moi ? "moi" : m.ia ? "ia" : "eux";
      h += '<div class="bl ' + cl + (suite ? " suite" : "") + '" data-m="' + m.id + '">' + (!m.moi && !suite && info && info.salon.type !== "duo" || (m.ia && !suite) ? '<span class="aut"' + (m.ia ? "" : ' style="color:' + coul(m.auteur) + '"') + ">" + esc(m.ia ? "✨ IA" : m.auteur) + "</span>" : "") +
        '<div class="bt">' + (m.supprime ? "<i>Message supprimé</i>" : txt(m.texte)) + '<time>' + quand(m.at).replace(/^(\d)/, "$1") + "</time></div></div>";
      prev = m;
    });
    f.innerHTML = h;
    if (bas) setTimeout(function () { window.scrollTo({ top: document.documentElement.scrollHeight }); }, 20);
  }
  function envoyer() {
    var ta = $("#slTexte"), t = ta.value.trim(); if (!t || envoi || !cour) return;
    envoi = true; ta.value = ""; grandir();
    var tmp = { id: dernier + 0.5, texte: t, moi: true, uid: "moi", auteur: "Toi", at: new Date().toISOString(), envoi: true };
    msgs.push(tmp); dessine(true);
    var ia = /(^|\s)@(ia|vide ?ta ?t[eê]te)\b/i.test(t);
    if (ia) $("#slIaAttente").hidden = false;
    appel("envoyer", { salon: cour, texte: t }).then(function (j) {
      envoi = false; $("#slIaAttente").hidden = true;
      msgs = msgs.filter(function (m) { return m !== tmp; });
      if (!j.id) { ta.value = t; V.toast(j.error === "quota" ? "Tu as envoyé beaucoup de messages aujourd'hui." : j.error === "canal" ? "Seuls les admins publient dans ce canal." : "Message non envoyé, réessaie."); dessine(false); return; }
      charge(false);
    }).catch(function () { envoi = false; $("#slIaAttente").hidden = true; msgs = msgs.filter(function (m) { return m !== tmp; }); ta.value = t; dessine(false); V.toast("Pas de connexion."); });
  }
  function grandir() { var ta = $("#slTexte"); ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 140) + "px"; }

  /* ---------- infos, invitation, membres ---------- */
  function lienInvite() { return info && info.salon.invite ? LIEN + "#i=" + info.salon.invite : ""; }
  function inviter() {
    var l = lienInvite(); if (!l) return;
    var s = info.salon, t = s.type === "duo" ? "Rejoins-moi sur Vide ta tête pour discuter" : (s.type === "canal" ? "Abonne-toi à mon canal « " : "Rejoins mon groupe « ") + (s.nom || "") + (s.type === "duo" ? "" : " » sur Vide ta tête");
    var p = $("#slPanneau");
    p.innerHTML = '<div class="sl-inv"><p class="ot">Invite ' + (s.type === "duo" ? "ton ami" : "tes amis") + '</p><p class="ap">Envoie ce lien. ' + (s.type === "duo" ? "La première personne qui l'ouvre rejoint la conversation." : "Chaque personne qui l'ouvre rejoint " + (s.type === "canal" ? "le canal." : "le groupe.")) + '</p><div class="sl-lien"><span>' + esc(l) + '</span></div><div class="row2"><button type="button" class="btn main" id="slPartage">Partager</button><button type="button" class="btn ghost" id="slCopie">Copier le lien</button></div><button type="button" class="lien" id="slFermeP">Fermer</button></div>';
    p.hidden = false; window.scrollTo({ top: 0 });
    $("#slPartage").onclick = function () { if (navigator.share) navigator.share({ title: "Vide ta tête", text: t, url: l }).catch(function () {}); else { $("#slCopie").click(); } };
    $("#slCopie").onclick = function () { (navigator.clipboard ? navigator.clipboard.writeText(l) : Promise.reject()).then(function () { V.toast("Lien copié."); }).catch(function () { V.toast(l); }); };
    $("#slFermeP").onclick = function () { p.hidden = true; };
  }
  function infos() {
    if (!info) return;
    var s = info.salon, adm = s.role === "admin", p = $("#slPanneau");
    p.innerHTML = '<div class="sl-inv"><p class="ot">' + esc(s.type === "duo" ? "Conversation privée" : s.nom) + "</p>" + (s.description ? '<p class="ap">' + esc(s.description) + "</p>" : "") +
      (adm && s.type !== "duo" ? '<label class="cv-f"><span>Nom</span><input id="slRen" maxlength="60" value="' + esc(s.nom || "") + '"></label><button type="button" class="btn ghost petit" id="slRenOk">Renommer</button>' : "") +
      (s.invite ? '<button type="button" class="btn main" id="slInv">Inviter avec un lien</button>' : "") +
      '<p class="lab">Membres (' + info.membres.length + ")</p><ul class=\"sl-mb\">" + info.membres.map(function (m) {
        return '<li><span class="av petit" style="background:' + coul(m.nom) + '">' + initiale(m.nom) + "</span><b>" + esc(m.nom) + (m.moi ? " (toi)" : "") + "</b>" + (m.role === "admin" ? "<small>admin</small>" : "") +
          (!m.moi ? '<span class="sl-act">' + (adm && s.type !== "duo" ? '<button type="button" class="lien" data-retirer="' + m.id + '">Retirer</button>' : "") + '<button type="button" class="lien rouge" data-bloquer="' + m.id + '">Bloquer</button></span>' : "") + "</li>";
      }).join("") + '</ul><button type="button" class="lien rouge" id="slQuitter">Quitter la conversation</button><button type="button" class="lien" id="slFermeP">Fermer</button></div>';
    p.hidden = false; window.scrollTo({ top: 0 });
    $("#slFermeP").onclick = function () { p.hidden = true; };
    if ($("#slInv")) $("#slInv").onclick = inviter;
    if ($("#slRenOk")) $("#slRenOk").onclick = function () { var n = $("#slRen").value.trim(); if (!n) return; appel("modifier", { salon: cour, nom: n }).then(function () { V.toast("Renommé."); p.hidden = true; charge(true); }); };
  }
  var conf = {};
  document.addEventListener("click", function (e) {
    var b;
    if ((b = e.target.closest("[data-salon]"))) { ouvrir(b.dataset.salon); return; }
    if (e.target.closest("#msgNouvBtn")) { if (!V.S.tok) { V.go("moi"); V.toast("Crée ton compte pour discuter avec tes amis."); return; } feuilleNouv($("#msgNouv").hidden); return; }
    if ((b = e.target.closest("[data-nouv]"))) { var t = b.dataset.nouv; if (t === "duo") creer("duo"); else { $("#nouvForm").hidden = false; $("#nouvForm").dataset.type = t; $("#nouvDesc").hidden = t !== "canal"; $("#nouvNom").placeholder = t === "canal" ? "Nom du canal" : "Nom du groupe"; $("#nouvNom").focus(); } return; }
    if (e.target.id === "nouvOk") { creer($("#nouvForm").dataset.type); return; }
    if (e.target.id === "psOk") { var p = ($("#psIn").value || "").trim(); if (p.length < 2) { V.toast("Au moins 2 lettres."); return; } appel("profil_set", { pseudo: p }).then(function (j) { if (j.pseudo) { pseudo = j.pseudo; chargeListe(); vueListe(); } }); return; }
    if (e.target.id === "slEnvoi") { envoyer(); return; }
    if (e.target.id === "slIa") { var ta = $("#slTexte"); if (!/@IA/i.test(ta.value)) ta.value = "@IA " + ta.value; ta.focus(); grandir(); return; }
    if (e.target.id === "slInfos") { infos(); return; }
    if ((b = e.target.closest("[data-bloquer]"))) { var u = b.dataset.bloquer; if (conf.b !== u) { conf.b = u; b.textContent = "Confirmer ?"; return; } appel("bloquer", { salon: cour, user: u }).then(function () { V.toast("Personne bloquée : tu ne vois plus ses messages."); $("#slPanneau").hidden = true; charge(true); }); return; }
    if ((b = e.target.closest("[data-retirer]"))) { appel("retirer", { salon: cour, user: b.dataset.retirer }).then(function () { V.toast("Retiré de la conversation."); infos(); charge(true); }); return; }
    if (e.target.id === "slQuitter") { if (conf.q !== cour) { conf.q = cour; e.target.textContent = "Touche encore pour confirmer"; return; } appel("quitter", { salon: cour }).then(function () { $("#slPanneau").hidden = true; V.go("messages"); V.toast("Tu as quitté la conversation."); }); return; }
    if ((b = e.target.closest(".bl:not(.moi):not(.ia) .bt"))) {
      var id = +b.parentNode.dataset.m;
      if (conf.s === id) { appel("signaler", { salon: cour, id: id, motif: "signalé depuis l'appli" }).then(function () { V.toast("Message signalé. Merci."); }); conf.s = null; return; }
      conf.s = id; V.toast("Touche encore ce message pour le signaler."); setTimeout(function () { if (conf.s === id) conf.s = null; }, 3000);
    }
    if ((b = e.target.closest(".bl.moi .bt"))) {
      var id2 = +b.parentNode.dataset.m; if (!id2 || id2 % 1) return;
      if (conf.d === id2) { appel("supprimer_msg", { salon: cour, id: id2 }).then(function () { msgs.forEach(function (m) { if (m.id === id2) { m.supprime = true; } }); dessine(false); }); conf.d = null; return; }
      conf.d = id2; V.toast("Touche encore pour supprimer ce message."); setTimeout(function () { if (conf.d === id2) conf.d = null; }, 3000);
    }
  });
  document.addEventListener("input", function (e) { if (e.target.id === "slTexte") grandir(); });
  document.addEventListener("keydown", function (e) { if (e.target.id === "slTexte" && e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer:fine)").matches) { e.preventDefault(); envoyer(); } });

  /* ---------- lien d'invitation : #i=CODE ---------- */
  var KI = "vtt.invite";
  function invitation(code) {
    V.go("invite");
    var z = $("#invZone"); z.innerHTML = '<p class="sl-charge">Chargement...</p>';
    appel("apercu", { code: code }).then(function (j) {
      if (!j.salon) { z.innerHTML = '<div class="msg-vide"><p><b>Ce lien n\'est plus valable</b></p><p>Demande un nouveau lien à la personne qui t\'a invité.</p><button type="button" class="btn main" data-go="messages">Aller à mes messages</button></div>'; return; }
      var s = j.salon;
      z.innerHTML = '<div class="msg-vide inv-carte"><span class="av grand" style="background:' + coul(s.nom || code) + '">' + (ICO[s.type] || "💬") + "</span><p><b>" + esc(j.salon.par || "Quelqu'un") + (s.type === "duo" ? " veut discuter avec toi" : s.type === "canal" ? " t'invite à suivre le canal" : " t'invite dans le groupe") + "</b></p>" + (s.type !== "duo" ? '<p class="inv-nom">' + esc(s.nom) + "</p>" : "") + (s.description ? "<p>" + esc(s.description) + "</p>" : "") + (s.type !== "duo" ? "<p>" + s.membres + " membre" + (s.membres > 1 ? "s" : "") + "</p>" : "") +
        '<button type="button" class="btn main" id="invOk">' + (V.S.tok ? "Rejoindre" : "Créer mon compte et rejoindre") + '</button><p class="ap">Vide ta tête : la messagerie avec une IA qui t\'aide au quotidien. Gratuit.</p></div>';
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
  function lienHash() { var m = location.hash.match(/^#i=([a-z0-9]{6,12})$/); if (m) { invitation(m[1]); return true; } return false; }
  window.addEventListener("hashchange", lienHash);

  V.messagesVue = function () { feuilleNouv(false); vueListe(); chargeListe(); clearInterval(tListe); tListe = setInterval(function () { if (!document.hidden) chargeListe(); }, 15000); };
  V.apresConnexion = function () { pseudo = null; chargeListe(); var c = null; try { c = localStorage.getItem(KI); } catch (e) {} if (c) rejoindre(c); };
  // badge des messages non lus, même quand on est ailleurs dans l'appli
  setInterval(function () { if (V.S.tok && !document.hidden && V.cur() !== "messages") chargeListe(); }, 45000);
  if (!lienHash()) { if (V.cur() === "messages") V.messagesVue(); else chargeListe(); }
})();
