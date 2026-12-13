// Mail de commande client à Justin (The Hive), envoyé depuis la messagerie Outlook contact@bzak.fr.
// L'application n'envoie rien elle-même : elle prépare le mail, Outlook l'envoie.
const HIVE_MAIL_FROM='contact@bzak.fr';
let hiveMailCourant=null;

function quantitesHive(v){
  const surStock=Math.max(0,Math.min(v.qty,v.preleveStock??v.qty));
  return {surStock,aCommander:v.qty-surStock};
}
function detailArticleHive(v,qty){
  const parts=[`${qty} × ${v.produitNom}`,`Couleur : ${v.couleur}`,`Taille : ${v.taille}`];
  if(v.motif)parts.push(`Motif : ${v.motif}`);
  return parts.join(' – ');
}
function commentaireHive(v){
  return (v.note||'').trim()||'AUCUN COMMENTAIRE – motif à préciser';
}
function empreinteHive(g){
  return JSON.stringify(g.lignes.map(v=>[v.id,v.qty,v.preleveStock,v.produitNom,v.couleur,v.motif,v.taille,v.note,v.client]));
}
function construireMailHive(g){
  const stockLignes=[],commandeLignes=[];
  g.lignes.forEach(v=>{
    const {surStock,aCommander}=quantitesHive(v);
    const comm=`   Commentaire : ${commentaireHive(v)}`;
    if(surStock)stockLignes.push(`- Marquage de ${detailArticleHive(v,surStock)}\n${comm}`);
    if(aCommander)commandeLignes.push(`- À commander + marquage de ${detailArticleHive(v,aCommander)}\n${comm}`);
  });
  const body=['Bonjour Justin,','voici une nouvelle commande pour :',''];
  if(stockLignes.length)body.push('* Sur stock :',...stockLignes,'');
  if(commandeLignes.length)body.push('* À commander (pas dans le stock) :',...commandeLignes,'');
  body.push('merci de me confirmer la bonne prise en compte de cette commande.','','Gaylord');
  return {
    subject:`Commande BZAK ${g.ref} ${g.client}`.replace(/[\r\n]+/g,' ').trim(),
    body:body.join('\n'),
    sansCommentaire:g.lignes.filter(v=>!(v.note||'').trim()).length
  };
}
function mailHiveEnvoye(g){
  const dates=g.lignes.map(v=>v.mailHive?.envoyeAt).filter(Boolean).sort();
  return dates.length?dates[dates.length-1]:null;
}
function boutonMailHive(g){
  const envoye=mailHiveEnvoye(g);
  return `<button class="btn ${envoye?'':'primary'}" data-mail-hive="${escapeHtml(g.id)}"><i class="fas fa-envelope" aria-hidden="true"></i> ${envoye?'Renvoyer le mail à Justin':'Mail à Justin'}</button>`+
    (envoye?`<span class="hive-mail-sent">Mail envoyé à Justin le ${new Date(envoye).toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})}</span>`:'');
}

function initMailHive(){
  document.body.insertAdjacentHTML('beforeend',`
    <dialog id="hive-mail" class="order-dialog" aria-labelledby="hive-mail-title">
      <div class="dialog-heading"><h2 id="hive-mail-title">Mail de commande à Justin</h2><button class="btn sm" type="button" onclick="document.getElementById('hive-mail').close()">Fermer</button></div>
      <p id="hive-mail-summary" class="orders-sub" style="margin-bottom:16px"></p>
      <div class="field"><label for="hive-from">Expéditeur (boîte Outlook)</label><input id="hive-from" readonly value="${HIVE_MAIL_FROM}"></div>
      <div class="field"><label for="hive-to">Destinataire</label><input id="hive-to" type="email" readonly value="${HIVE_EMAIL}"></div>
      <div class="field"><label for="hive-subject">Objet</label><input id="hive-subject" maxlength="200"></div>
      <div class="field"><label for="hive-body">Message (modifiable avant envoi)</label><textarea id="hive-body"></textarea></div>
      <div class="alert warning" id="hive-no-comment" hidden></div>
      <p class="order-note" id="hive-length"></p>
      <div class="btn-row">
        <button class="btn primary" type="button" onclick="ouvrirOutlookHive()"><i class="fas fa-envelope" aria-hidden="true"></i> Ouvrir dans Outlook</button>
        <button class="btn" type="button" onclick="telechargerEmlHive()">Brouillon Outlook (.eml)</button>
        <button class="btn" type="button" onclick="copierMailHive()">Copier le message</button>
      </div>
      <p class="order-note">Outlook s’ouvre avec le mail prêt : vérifiez que l’expéditeur est bien ${HIVE_MAIL_FROM}, puis cliquez sur Envoyer.</p>
      <div class="btn-row" style="margin-top:12px"><button class="btn" type="button" onclick="confirmerMailHive()">J’ai envoyé ce mail</button><span id="hive-flash" role="status"></span></div>
    </dialog>`);
  ['hive-subject','hive-body'].forEach(id=>document.getElementById(id).addEventListener('input',majLongueurHive));
  document.getElementById('hive-mail').addEventListener('close',()=>{hiveMailCourant=null;});
  document.addEventListener('click',event=>{
    const b=event.target.closest('[data-mail-hive]');
    if(b){event.preventDefault();event.stopPropagation();ouvrirMailHive(b.dataset.mailHive);}
  },true);
}
function ouvrirMailHive(id){
  const g=groupesCommandesClients().find(g=>g.id===id);
  if(!g){alert('Cette commande n’existe plus.');return;}
  const mail=construireMailHive(g);
  hiveMailCourant={id,empreinte:empreinteHive(g)};
  document.getElementById('hive-subject').value=mail.subject;
  document.getElementById('hive-body').value=mail.body;
  const q=g.lignes.reduce((a,v)=>{const x=quantitesHive(v);a.s+=x.surStock;a.c+=x.aCommander;return a;},{s:0,c:0});
  document.getElementById('hive-mail-summary').textContent=`${g.client} · ${g.ref} · ${q.s} article(s) sur stock · ${q.c} article(s) à commander`;
  const warn=document.getElementById('hive-no-comment');
  warn.hidden=!mail.sansCommentaire;
  warn.textContent=mail.sansCommentaire?`${mail.sansCommentaire} article(s) sans commentaire : le motif n’est pas précisé pour Justin. Complétez le message ou la commande avant l’envoi.`:'';
  document.getElementById('hive-flash').textContent='';
  majLongueurHive();
  document.getElementById('hive-mail').showModal();
}
function champsHive(){
  return {subject:document.getElementById('hive-subject').value.replace(/[\r\n]/g,' ').trim(),body:document.getElementById('hive-body').value.trim()};
}
function uriHive(){
  const {subject,body}=champsHive();
  return `mailto:${HIVE_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\r?\n/g,'\r\n'))}`;
}
function majLongueurHive(){
  document.getElementById('hive-length').textContent=uriHive().length>1800
    ?'Message long : si Outlook le coupe, utilisez « Brouillon Outlook (.eml) » qui conserve tout le contenu.':'';
}
function groupeHiveValide(){
  if(!hiveMailCourant)return null;
  const g=groupesCommandesClients().find(g=>g.id===hiveMailCourant.id);
  if(!g||empreinteHive(g)!==hiveMailCourant.empreinte){alert('La commande a changé depuis l’ouverture. Fermez et rouvrez le mail.');return null;}
  const {subject,body}=champsHive();
  if(!subject||!body){flash('hive-flash','Objet et message requis.','err');return null;}
  return g;
}
function ouvrirOutlookHive(){
  if(!groupeHiveValide())return;
  const a=document.createElement('a');a.href=uriHive();
  document.body.append(a);a.click();a.remove();
  flash('hive-flash','Outlook ouvert. Envoyez le mail, puis confirmez ci-dessous.','ok');
}
function telechargerEmlHive(){
  const g=groupeHiveValide();if(!g)return;
  const {subject,body}=champsHive();
  const encodedSubject=[...subject].reduce((chunks,char)=>{
    const last=chunks.length-1;
    if(last>=0&&new TextEncoder().encode(chunks[last]+char).length<=42)chunks[last]+=char;else chunks.push(char);
    return chunks;
  },[]).map(s=>`=?UTF-8?B?${utf8Base64(s)}?=`).join('\r\n ');
  const eml=[`From: BZAK <${HIVE_MAIL_FROM}>`,`To: ${HIVE_EMAIL}`,`Subject: ${encodedSubject}`,'X-Unsent: 1','MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',
    utf8Base64(body.replace(/\r?\n/g,'\r\n')).match(/.{1,76}/g).join('\r\n'),''].join('\r\n');
  downloadBlob(new Blob([eml],{type:'message/rfc822'}),`Commande-BZAK-${g.ref}.eml`);
  flash('hive-flash','Brouillon téléchargé : ouvrez-le dans Outlook puis cliquez sur Envoyer.','ok');
}
async function copierMailHive(){
  if(!groupeHiveValide())return;
  const {subject,body}=champsHive();
  try{await navigator.clipboard.writeText(`À : ${HIVE_EMAIL}\nObjet : ${subject}\n\n${body}`);flash('hive-flash','Message copié.','ok');}
  catch(_){document.getElementById('hive-body').select();flash('hive-flash','Copie bloquée : copiez le texte sélectionné.','err');}
}
function confirmerMailHive(){
  const g=groupeHiveValide();if(!g)return;
  const ids=new Set(g.lignes.map(v=>v.id));
  const aCommander=commandesStock.filter(c=>ids.has(c.venteId)&&!pourStock(c)&&isPendingOrder(c));
  const total=aCommander.reduce((s,c)=>s+remainingOrder(c),0);
  if(!confirm(`Confirmez-vous avoir envoyé ce mail à ${HIVE_EMAIL} depuis ${HIVE_MAIL_FROM} ?${total?`\n\nLes ${total} article(s) à commander de cette commande passeront en « Commandée · The Hive ».`:''}`))return;
  const {subject,body}=champsHive(),now=new Date().toISOString();
  g.lignes.forEach(v=>{v.mailHive={envoyeAt:now,destinataire:HIVE_EMAIL,expediteur:HIVE_MAIL_FROM,objet:subject};});
  aCommander.forEach(c=>{c.statut='commandee';c.commandeeAt=now;c.reference=c.reference||g.ref;c.mailConfirme={destinataire:HIVE_EMAIL,objet:subject,message:body};});
  save();document.getElementById('hive-mail').close();
  renderCommandesClients();renderLogistique();renderCommandes();
}
