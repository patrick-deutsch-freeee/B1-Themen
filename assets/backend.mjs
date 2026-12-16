import { projectUrl, publishableKey } from './supabase-config.mjs';

export async function loadPublishedCourse() {
  const url = new URL('/rest/v1/course_content', projectUrl);
  url.searchParams.set('select', 'content_key,payload');
  const response = await fetch(url, {
    headers: { apikey: publishableKey },
    signal: AbortSignal.timeout(3500)
  });
  if (!response.ok) throw new Error('Kursdaten konnten nicht geladen werden.');
  const rows = new Map((await response.json()).map(row=>[row.content_key,row.payload]));
  const sections = ['reading','listening','writing','speaking','flashcards','readingMockExams','manifest'];
  const snapshot = rows.get('snapshot');
  const answers = rows.get('speaking_answers');
  if (!snapshot || !answers || sections.some(key=>!rows.has(key))) {
    throw new Error('Kursdaten sind unvollständig.');
  }
  const base = Object.fromEntries(sections.map(key=>[key,rows.get(key)]));
  return [{...snapshot,base},answers];
}

export function setupAccount(onAccessChange) {
  const get = id=>document.getElementById(id);
  const trigger = get('account-trigger');
  const dialog = get('account-dialog');
  const form = get('account-form');
  const status = get('account-status');
  const signOut = get('account-signout');
  const accountEmail = get('account-email');
  const switcher = get('account-switch');
  const loginTab = get('account-login');
  const registerTab = get('account-register');
  const submit = get('account-submit');
  const hint = get('account-hint');
  const password = form.elements.namedItem('password');
  let clientPromise;
  let registering = false;

  function client() {
    clientPromise ??= import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/+esm')
      .then(({createClient})=>{
        const instance = createClient(projectUrl,publishableKey);
        instance.auth.onAuthStateChange((_event,session)=>showSession(session));
        return instance;
      });
    return clientPromise;
  }

  function setMode(register) {
    registering = register;
    loginTab.setAttribute('aria-pressed',String(!register));
    registerTab.setAttribute('aria-pressed',String(register));
    submit.textContent = register ? 'Konto erstellen' : 'Anmelden';
    hint.textContent = register
      ? 'Erstelle ein Konto und bestätige deine E-Mail-Adresse.'
      : 'Melde dich an, um alle Sprechthemen zu öffnen.';
    password.autocomplete = register ? 'new-password' : 'current-password';
    password.minLength = register ? 8 : 0;
    password.value = '';
    status.textContent = '';
  }

  function showSession(session) {
    const signedIn = Boolean(session?.user?.email_confirmed_at);
    form.hidden = signedIn;
    signOut.hidden = !signedIn;
    switcher.hidden = signedIn;
    hint.hidden = signedIn;
    accountEmail.hidden = !signedIn;
    accountEmail.textContent = signedIn ? session.user.email || '' : '';
    onAccessChange(signedIn);
  }

  function open() {
    if (dialog.open) return;
    status.textContent = '';
    dialog.showModal();
    client().catch(()=>{status.textContent = 'Anmeldung ist gerade nicht verfügbar.';});
  }

  trigger.hidden = false;
  trigger.onclick = open;
  loginTab.onclick = ()=>setMode(false);
  registerTab.onclick = ()=>setMode(true);
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const register = registering;
    submit.disabled = loginTab.disabled = registerTab.disabled = true;
    status.textContent = '';
    const credentials = {email:form.elements.namedItem('email').value.trim(),password:password.value};
    try {
      const auth = (await client()).auth;
      const result = register
        ? await auth.signUp({...credentials,options:{emailRedirectTo:new URL('./',location.href).href}})
        : await auth.signInWithPassword(credentials);
      if (result.error) {
        status.textContent = result.error.code === 'email_not_confirmed'
          ? 'Bestätige zuerst deine E-Mail-Adresse.'
          : register
            ? 'Registrierung fehlgeschlagen. Prüfe deine Angaben oder versuche es später erneut.'
            : 'Anmeldung fehlgeschlagen. Prüfe deine E-Mail-Adresse und dein Passwort.';
        return;
      }
      password.value = '';
      if (result.data.session?.user?.email_confirmed_at) {
        dialog.close();
      } else {
        status.textContent = 'Wenn die Registrierung möglich war, findest du einen Bestätigungslink in deinem Postfach.';
      }
    } catch {
      status.textContent = 'Die Verbindung ist gerade nicht verfügbar.';
    } finally {
      submit.disabled = loginTab.disabled = registerTab.disabled = false;
    }
  });
  signOut.onclick = async ()=>{
    signOut.disabled = true;
    try {
      const {error} = await (await client()).auth.signOut({scope:'local'});
      if (error) {
        status.textContent = 'Abmeldung fehlgeschlagen.';
      } else {
        setMode(false);
        status.textContent = 'Du bist abgemeldet.';
      }
    } catch {
      status.textContent = 'Die Verbindung ist gerade nicht verfügbar.';
    } finally {
      signOut.disabled = false;
    }
  };
  client().catch(()=>{});
  return open;
}
