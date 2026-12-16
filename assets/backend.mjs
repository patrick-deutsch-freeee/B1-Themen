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

export function setupAccount() {
  const trigger = document.getElementById('account-trigger');
  const dialog = document.getElementById('account-dialog');
  const form = document.getElementById('account-form');
  const status = document.getElementById('account-status');
  const signOut = document.getElementById('account-signout');
  const accountEmail = document.getElementById('account-email');
  const password = form.elements.namedItem('password');
  let clientPromise;

  function client() {
    clientPromise ??= import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/+esm')
      .then(({createClient})=>{
        const instance = createClient(projectUrl,publishableKey);
        instance.auth.onAuthStateChange((_event,session)=>showSession(session));
        return instance;
      });
    return clientPromise;
  }

  function showSession(session) {
    const signedIn = Boolean(session?.user);
    form.hidden = signedIn;
    signOut.hidden = !signedIn;
    accountEmail.textContent = session?.user?.email || '';
    trigger.textContent = signedIn ? 'Konto' : 'Anmelden';
  }

  trigger.hidden = false;
  trigger.onclick = ()=>{
    status.textContent = '';
    dialog.showModal();
    client().catch(()=>{status.textContent = 'Anmeldung ist gerade nicht verfügbar.';});
  };
  for (const button of form.querySelectorAll('button[type="submit"]')) {
    button.addEventListener('focus',()=>{
      password.autocomplete = button.value === 'register' ? 'new-password' : 'current-password';
    });
  }
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const register = event.submitter?.value === 'register';
    if (register && password.value.length < 8) {
      status.textContent = 'Verwende mindestens acht Zeichen für dein Passwort.';
      return;
    }
    const buttons = [...form.querySelectorAll('button[type="submit"]')];
    buttons.forEach(button=>{button.disabled = true;});
    status.textContent = '';
    const credentials = {email:form.elements.namedItem('email').value.trim(),password:password.value};
    try {
      const auth = (await client()).auth;
      const result = register
        ? await auth.signUp({...credentials,options:{emailRedirectTo:new URL('./',location.href).href}})
        : await auth.signInWithPassword(credentials);
      if (result.error) {
        status.textContent = register ? 'Registrierung fehlgeschlagen. Prüfe deine Eingaben.' : 'Anmeldung fehlgeschlagen. Prüfe deine E-Mail-Adresse und dein Passwort.';
        return;
      }
      password.value = '';
      status.textContent = result.data.session ? 'Du bist angemeldet.' : 'Wenn die Registrierung möglich war, findest du einen Bestätigungslink in deinem Postfach.';
    } catch {
      status.textContent = 'Die Verbindung ist gerade nicht verfügbar.';
    } finally {
      buttons.forEach(button=>{button.disabled = false;});
    }
  });
  signOut.onclick = async ()=>{
    signOut.disabled = true;
    try {
      const {error} = await (await client()).auth.signOut({scope:'local'});
      status.textContent = error ? 'Abmeldung fehlgeschlagen.' : 'Du bist abgemeldet.';
    } catch {
      status.textContent = 'Die Verbindung ist gerade nicht verfügbar.';
    } finally {
      signOut.disabled = false;
    }
  };
  client().catch(()=>{});
}
