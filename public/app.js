const app = document.querySelector('#app');
const demo = location.hostname.endsWith('github.io') || new URLSearchParams(location.search).has('demo');
const initialDemo = {
  me: { id: 1, name: 'Camille Martin', username: 'camille', phone: '06 00 00 00 00', instagram: '@camille.exemple', facebook: 'Camille Exemple' },
  friends: [
    { friendship_id: 1, id: 2, name: 'Léa Dubois', username: 'lea', status: 'accepted', sender: 1, instagram: '@lea.exemple', facebook: 'Léa Exemple', phone: '06 00 00 00 01' },
    { friendship_id: 2, id: 3, name: 'Thomas Bernard', username: 'thomas', status: 'accepted', sender: 3, instagram: '@thomas.exemple', facebook: '', phone: '06 00 00 00 02' },
    { friendship_id: 3, id: 4, name: 'Inès Petit', username: 'ines', status: 'pending', sender: 4 }
  ],
  codes: [
    { id: 1, user_id: 2, name: 'Léa Dubois', username: 'lea', service: 'BlaBlaCar', code: 'LEA-VOYAGE', description: 'Un coup de pouce pour votre prochain trajet.', link: '' },
    { id: 2, user_id: 3, name: 'Thomas Bernard', username: 'thomas', service: 'HelloFresh', code: 'THOMAS-AMI', description: 'De bonnes recettes à partager.', link: '' },
    { id: 3, user_id: 1, name: 'Camille Martin', username: 'camille', service: 'Deezer', code: 'CAMILLE-MUSIQUE', description: 'De la musique pour tout le monde.', link: '' },
    { id: 4, user_id: 2, name: 'Léa Dubois', username: 'lea', service: 'Vinted', code: 'LEA-SECONDEMAIN', description: 'Pour donner une seconde vie aux vêtements.', link: '' },
    { id: 5, user_id: 3, name: 'Thomas Bernard', username: 'thomas', service: 'Revolut', code: 'THOMAS-BONJOUR', description: 'Un petit bonus de bienvenue.', link: '' },
    { id: 6, user_id: 1, name: 'Camille Martin', username: 'camille', service: 'Back Market', code: 'CAMILLE-REUSE', description: 'Le reconditionné, c’est encore mieux entre amis.', link: '' }
  ]
};
const demoKey = 'lecercle-demo-v1';
let demoData = demo ? JSON.parse(localStorage.getItem(demoKey) || 'null') || structuredClone(initialDemo) : null;
let me = null, friends = [], codes = [], page = 'codes', modal = null, authMode = 'login';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const initials = name => name.split(/\s+/).slice(0, 2).map(s => s[0] || '').join('').toUpperCase();
function toast(message) {
  const el = document.querySelector('#toast'); el.textContent = message; el.classList.add('show');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove('show'), 3000);
}
async function api(path, method = 'GET', data) {
  if (demo) {
    const id = Number(path.split('/').pop());
    if (path === '/me' && method === 'GET') return demoData.me;
    if (path === '/me' && method === 'PUT') {
      Object.assign(demoData.me, data);
      demoData.codes.filter(c => c.user_id === 1).forEach(c => { c.name = demoData.me.name; });
    }
    else if (path === '/friends' && method === 'GET') return demoData.friends;
    else if (path === '/codes' && method === 'GET') return demoData.codes.filter(c => c.user_id === 1 || demoData.friends.some(f => f.id === c.user_id && f.status === 'accepted'));
    else if (path === '/friends' && method === 'POST') {
      const username = data.username.trim().toLowerCase();
      if (!/^[a-z0-9_]{3,30}$/.test(username) || username === demoData.me.username || demoData.friends.some(f => f.username === username)) throw Error('Identifiant invalide ou invitation déjà présente.');
      demoData.friends.push({ friendship_id: Date.now(), id: Date.now(), name: username, username, status: 'pending', sender: 1 });
    } else if (path.startsWith('/friends/') && method === 'PUT') demoData.friends.find(f => f.friendship_id === id).status = 'accepted';
    else if (path.startsWith('/friends/') && method === 'DELETE') demoData.friends = demoData.friends.filter(f => f.friendship_id !== id);
    else if (path === '/codes' && method === 'POST') demoData.codes.unshift({ ...data, id: Date.now(), user_id: 1, name: demoData.me.name, username: demoData.me.username });
    else if (path.startsWith('/codes/') && method === 'PUT') Object.assign(demoData.codes.find(c => c.id === id && c.user_id === 1), data);
    else if (path.startsWith('/codes/') && method === 'DELETE') demoData.codes = demoData.codes.filter(c => c.id !== id || c.user_id !== 1);
    localStorage.setItem(demoKey, JSON.stringify(demoData));
    return {};
  }
  const response = await fetch(`api${path}`, { method, headers: data ? { 'Content-Type': 'application/json' } : {}, body: data ? JSON.stringify(data) : undefined });
  const result = await response.json();
  if (!response.ok) throw Error(result.error || 'Une erreur est survenue.');
  return result;
}
async function refresh() {
  [me, friends, codes] = await Promise.all([api('/me'), api('/friends'), api('/codes')]);
}
const field = (label, name, value = '', extra = '') => `<label class="field"><span>${label}</span><input name="${name}" value="${esc(value)}" ${extra}></label>`;
function renderAuth() {
  app.innerHTML = `<div class="auth"><div class="auth-intro"><div class="brand"><span class="mark">✳</span> le cercle</div><h1>Les bons plans sont encore meilleurs entre amis.</h1><p>Tous les codes de parrainage de votre cercle, au même endroit. Partagez les vôtres et retrouvez ceux de vos proches en un clin d’œil.</p></div><div class="panel"><div class="eyebrow">Bienvenue dans le cercle</div><h2>${authMode === 'login' ? 'Ravi de vous revoir.' : 'Créez votre compte.'}</h2><form id="auth-form">${authMode === 'register' ? field('Votre nom', 'name', '', 'required maxlength="60" autocomplete="name"') : ''}${field('Identifiant', 'username', '', 'required minlength="3" maxlength="30" pattern="[A-Za-z0-9_]+" autocomplete="username"')}${field('Mot de passe', 'password', '', `required type="password" minlength="10" maxlength="128" autocomplete="${authMode === 'login' ? 'current-password' : 'new-password'}"`)}<button class="btn">${authMode === 'login' ? 'Se connecter' : 'Créer mon compte'}</button></form><p class="auth-toggle">${authMode === 'login' ? 'Pas encore de compte ?' : 'Déjà inscrit ?'} <button data-action="auth-toggle">${authMode === 'login' ? 'Créer un compte' : 'Se connecter'}</button></p><p class="muted">Les informations de votre profil sont partagées uniquement avec vos amis acceptés.</p></div></div>`;
}
function codeCards() {
  const query = document.querySelector('#search')?.value.trim().toLowerCase() || '';
  const filtered = codes.filter(c => `${c.service} ${c.name} ${c.code} ${c.description}`.toLowerCase().includes(query));
  return filtered.length ? filtered.map(c => `<article class="card"><div class="card-top"><div class="service-icon">${esc(c.service[0].toUpperCase())}</div><span class="tag">${c.user_id === me.id ? 'Mon code' : `Par ${esc(c.name.split(' ')[0])}`}</span></div><h3>${esc(c.service)}</h3><p>${esc(c.description || 'Un bon plan partagé avec votre cercle.')}</p><div class="code-row"><div class="code">${esc(c.code)}</div><button class="copy" data-action="copy" data-id="${c.id}">Copier</button></div><div class="card-links">${c.link ? `<a href="${esc(c.link)}" target="_blank" rel="noopener noreferrer">Ouvrir l’offre ↗</a>` : ''}${c.user_id === me.id ? `<button data-action="edit-code" data-id="${c.id}">Modifier</button><button data-action="delete-code" data-id="${c.id}">Supprimer</button>` : ''}</div></article>`).join('') : '<div class="empty">Aucun code trouvé. Partagez le premier avec votre cercle !</div>';
}
function renderCodes() {
  const accepted = friends.filter(f => f.status === 'accepted').length;
  return `<section class="hero"><div><div class="eyebrow">Le partage, c’est gagnant</div><h1>Les bons plans de votre cercle.</h1><p>Retrouvez les codes de vos amis et partagez les vôtres. Simple, pratique et toujours à portée de main.</p></div><button class="btn" data-action="add-code">＋ Ajouter un code</button></section><div class="stats"><div class="stat"><b>${codes.length}</b><span>Codes partagés</span></div><div class="stat"><b>${accepted}</b><span>Amis dans votre cercle</span></div><div class="stat"><b>${codes.filter(c => c.user_id === me.id).length}</b><span>Mes codes</span></div></div><div class="section-head"><div><h2>Les codes du cercle</h2><p>Des petits avantages, partagés entre proches.</p></div><input id="search" class="search" type="search" placeholder="Rechercher un service, un ami…" aria-label="Rechercher un code"></div><div class="cards" id="cards">${codeCards()}</div>`;
}
function renderFriends() {
  const accepted = friends.filter(f => f.status === 'accepted'), pending = friends.filter(f => f.status === 'pending');
  const list = (items, isPending) => items.length ? items.map(f => `<div class="friend"><div class="friend-info"><div class="avatar">${esc(initials(f.name))}</div><div><strong>${esc(f.name)}</strong><p>@${esc(f.username)}${isPending ? (f.sender === me.id ? ' · Invitation envoyée' : ' · Vous invite') : ''}</p>${!isPending ? `<p>${[f.phone, f.instagram, f.facebook].filter(Boolean).map(esc).join(' · ') || 'Aucune coordonnée partagée'}</p>` : ''}</div></div><div class="actions">${isPending && f.sender !== me.id ? `<button class="btn" data-action="accept-friend" data-id="${f.friendship_id}">Accepter</button>` : ''}<button class="btn ghost danger" data-action="delete-friend" data-id="${f.friendship_id}">${isPending ? 'Retirer' : 'Supprimer'}</button></div></div>`).join('') : '<p class="muted">Rien à afficher pour le moment.</p>';
  return `<div class="section-head"><div><h2>Votre cercle</h2><p>Invitez vos proches grâce à leur identifiant Le Cercle.</p></div></div><div class="grid-two"><div><div class="panel"><h3>Mes amis</h3>${list(accepted, false)}</div><div class="panel"><h3>Invitations</h3>${list(pending, true)}</div></div><div><div class="panel"><h3>Inviter un ami</h3><p class="muted">Votre ami doit d’abord créer un compte. Ses coordonnées et ses codes seront visibles après acceptation.</p><form id="friend-form">${field('Son identifiant', 'username', '', 'required maxlength="30" placeholder="ex. lea"')}<button class="btn">Envoyer l’invitation</button></form></div><div class="panel"><h3>Réseaux sociaux</h3><p class="muted">Les identifiants Instagram et Facebook ainsi que les numéros sont renseignés volontairement dans le profil. Aucune liste de contacts n’est importée automatiquement.</p></div></div></div>`;
}
function renderProfile() {
  return `<div class="section-head"><div><h2>Mon profil</h2><p>Ces informations ne sont visibles que par vos amis acceptés.</p></div></div><div class="panel"><form id="profile-form">${field('Nom affiché', 'name', me.name, 'required maxlength="60"')}${field('Téléphone (facultatif)', 'phone', me.phone, 'type="tel" maxlength="40"')}${field('Instagram (facultatif)', 'instagram', me.instagram, 'maxlength="100" placeholder="@votrecompte"')}${field('Facebook (facultatif)', 'facebook', me.facebook, 'maxlength="100"')}<p class="muted">Votre identifiant : @${esc(me.username)}</p><button class="btn">Enregistrer</button></form></div>`;
}
function renderModal() {
  if (!modal) return '';
  const c = modal === 'new' ? {} : codes.find(x => x.id === modal);
  if (!c) return '';
  return `<div class="modal-backdrop"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><h2 id="modal-title">${modal === 'new' ? 'Partager un code' : 'Modifier mon code'}</h2><form id="code-form">${field('Service ou application', 'service', c.service, 'required maxlength="80" placeholder="ex. Deezer"')}${field('Code de parrainage', 'code', c.code, 'required maxlength="120" placeholder="Votre code"')}${field('Lien de parrainage (facultatif)', 'link', c.link, 'type="url" maxlength="500" placeholder="https://"')}<label class="field"><span>Petit mot (facultatif)</span><textarea name="description" maxlength="240" placeholder="Quelques mots sur votre offre…">${esc(c.description)}</textarea></label><div class="form-actions"><button type="button" class="btn secondary" data-action="close-modal">Annuler</button><button class="btn">Enregistrer</button></div></form></div></div>`;
}
function render() {
  if (!me) return renderAuth();
  app.innerHTML = `${demo ? '<div class="demo-banner"><strong>Mode démo</strong> · Données fictives enregistrées uniquement dans ce navigateur. <button class="btn ghost" data-action="reset-demo">Réinitialiser</button></div>' : ''}<header><div class="shell"><div class="topbar"><div class="brand"><span class="mark">✳</span> le cercle</div><div class="top-right"><span class="small">Bonjour, ${esc(me.name.split(' ')[0])} !</span><div class="avatar">${esc(initials(me.name))}</div>${!demo ? '<button class="btn ghost" data-action="logout">Déconnexion</button>' : ''}</div></div><nav class="nav" aria-label="Navigation principale"><button data-page="codes" class="${page === 'codes' ? 'active' : ''}">Codes du cercle</button><button data-page="friends" class="${page === 'friends' ? 'active' : ''}">Mes amis</button><button data-page="profile" class="${page === 'profile' ? 'active' : ''}">Mon profil</button></nav></div></header><main class="shell"><div class="content">${page === 'codes' ? renderCodes() : page === 'friends' ? renderFriends() : renderProfile()}</div></main>${renderModal()}`;
  if (modal) document.querySelector('.modal input')?.focus();
}
app.addEventListener('input', event => { if (event.target.id === 'search') document.querySelector('#cards').innerHTML = codeCards(); });
app.addEventListener('click', async event => {
  const pageButton = event.target.closest('[data-page]');
  if (pageButton) { page = pageButton.dataset.page; modal = null; render(); return; }
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const action = button.dataset.action, id = Number(button.dataset.id);
  try {
    if (action === 'auth-toggle') { authMode = authMode === 'login' ? 'register' : 'login'; render(); }
    else if (action === 'add-code') { modal = 'new'; render(); }
    else if (action === 'edit-code') { modal = id; render(); }
    else if (action === 'close-modal') { modal = null; render(); }
    else if (action === 'copy') { await navigator.clipboard.writeText(codes.find(c => c.id === id).code); toast('Code copié !'); }
    else if (action === 'logout') { await api('/logout', 'POST'); me = null; render(); }
    else if (action === 'reset-demo' && confirm('Réinitialiser toutes les données fictives de cette démo ?')) { demoData = structuredClone(initialDemo); localStorage.removeItem(demoKey); await refresh(); page = 'codes'; render(); toast('Démo réinitialisée.'); }
    else if (action === 'delete-code' && confirm('Supprimer ce code ?')) { await api(`/codes/${id}`, 'DELETE'); await refresh(); render(); toast('Code supprimé.'); }
    else if (action === 'delete-friend' && confirm('Retirer cette relation ?')) { await api(`/friends/${id}`, 'DELETE'); await refresh(); render(); toast('Relation retirée.'); }
    else if (action === 'accept-friend') { await api(`/friends/${id}`, 'PUT', {}); await refresh(); render(); toast('Invitation acceptée.'); }
  } catch (error) { toast(error.message); }
});
app.addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.target, data = Object.fromEntries(new FormData(form));
  try {
    if (form.id === 'auth-form') { await api(authMode === 'login' ? '/login' : '/register', 'POST', data); await refresh(); }
    else if (form.id === 'friend-form') { await api('/friends', 'POST', data); await refresh(); toast('Invitation envoyée.'); }
    else if (form.id === 'profile-form') { await api('/me', 'PUT', data); await refresh(); toast('Profil enregistré.'); }
    else if (form.id === 'code-form') {
      if (data.link && !/^https?:\/\//i.test(data.link)) throw Error('Le lien doit commencer par http:// ou https://.');
      await api(modal === 'new' ? '/codes' : `/codes/${modal}`, modal === 'new' ? 'POST' : 'PUT', data); modal = null; await refresh(); toast('Code enregistré.');
    }
    render();
  } catch (error) { toast(error.message); }
});
async function init() {
  try { await refresh(); } catch (error) {
    if (!demo && error.message === 'Connectez-vous pour continuer.') me = null;
    else { app.textContent = 'Impossible de charger l’application. Vérifiez la connexion puis rechargez la page.'; return; }
  }
  render();
}
init();
