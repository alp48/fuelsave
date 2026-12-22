const SPRIT = ['Super E5', 'Super E10', 'Super Plus', 'Diesel'];
const MENGE = ['30 Liter', '40 Liter', '50 Liter', 'Volltanken'];
const antwort = (status, fehler) => Response.json(fehler ? { ok: false, fehler } : { ok: true }, { status });

export async function onRequestPost({ request, env }) {
  if (!env.TURNSTILE_SECRET || !env.RESEND_API_KEY || !env.MAIL_TO)
    return antwort(503, 'Der Empfang ist noch nicht eingerichtet.');

  let d;
  try { d = await request.json(); } catch { return antwort(400, 'Ungültige Anfrage.'); }
  if (!d || d.website) return antwort(400, 'Ungültige Anfrage.');

  const fahrzeug = String(d.fahrzeug || '').trim();
  const telefon = String(d.telefon || '').trim();
  const ziffern = telefon.replace(/\D/g, '').length;
  if (!SPRIT.includes(d.kraftstoff)) return antwort(400, 'Bitte wähle einen Kraftstoff.');
  if (!MENGE.includes(d.menge)) return antwort(400, 'Bitte wähle eine Tankmenge.');
  if (fahrzeug.length < 3 || fahrzeug.length > 100) return antwort(400, 'Bitte gib dein Fahrzeug an.');
  if (telefon.length > 25 || !/^\+?[\d\s\/()-]+$/.test(telefon) || ziffern < 7 || ziffern > 15)
    return antwort(400, 'Bitte gib eine gültige Telefonnummer ein.');

  const check = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: String(d['cf-turnstile-response'] || '') }),
  }).then(r => r.json());
  if (!check.success) return antwort(403, 'Spam-Prüfung fehlgeschlagen. Bitte versuch es noch einmal.');

  const zeit = new Date().toLocaleString('de-DE', { timeZone: 'Europe/Berlin' });
  const mail = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.MAIL_FROM || 'FuelSave <onboarding@resend.dev>',
      to: env.MAIL_TO,
      subject: 'Neue Tankanfrage',
      text: `Kraftstoff: ${d.kraftstoff}\nMenge: ${d.menge}\nFahrzeug: ${fahrzeug}\nTelefon: ${telefon}\nZeit: ${zeit}`,
    }),
  });
  return mail.ok ? antwort(200) : antwort(502, 'Senden hat nicht geklappt. Bitte versuch es noch einmal.');
}
