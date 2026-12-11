// Página del simulador local de "Continuar con Google".
// No imita la marca de Google: se presenta como un simulador de desarrollo.

const escape = (value: string): string => value
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

export const MOCK_ACCOUNTS = [
  { name: 'Camila Demo', email: 'demo@copiloto.local', note: 'Ya tiene cuenta con contraseña → se vincula' },
  { name: 'Rosa Pastelería', email: 'rosa.pasteleria@example.com', note: 'Cuenta nueva → se registra' },
  { name: 'Luis Muebles', email: 'luis.muebles@example.com', note: 'Cuenta nueva → se registra' }
]

export interface MockConsentParams {
  state: string
  nonce: string
  codeChallenge: string
  redirectUri: string
}

export function renderMockConsentPage (params: MockConsentParams, authorizePath: string): string {
  const base = new URLSearchParams({ state: params.state, nonce: params.nonce, code_challenge: params.codeChallenge, redirect_uri: params.redirectUri })
  const accountLink = (email: string, name: string) => `${authorizePath}?${new URLSearchParams({ ...Object.fromEntries(base), email, name }).toString()}`
  const cancelLink = `${params.redirectUri}?${new URLSearchParams({ error: 'access_denied', state: params.state }).toString()}`
  const hidden = [...base.entries()].map(([key, value]) => `<input type="hidden" name="${escape(key)}" value="${escape(value)}">`).join('')

  const accounts = MOCK_ACCOUNTS.map(account => `
    <a class="account" href="${escape(accountLink(account.email, account.name))}">
      <span class="avatar">${escape(account.name.slice(0, 1))}</span>
      <span class="who"><strong>${escape(account.name)}</strong><span>${escape(account.email)}</span><em>${escape(account.note)}</em></span>
    </a>`).join('')

  return `<!doctype html>
<html lang="es-CL">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Simulador de ingreso con Google · local</title>
<style>
  :root { color-scheme: light; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f4f4f7; color: #1f1f2b; padding: 16px; box-sizing: border-box; }
  main { width: 100%; max-width: 420px; background: #fff; border: 1px solid #e3e3ea; border-radius: 16px; padding: 28px; box-shadow: 0 10px 30px rgba(0,0,0,.06); }
  .tag { display: inline-block; font-size: 11px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; background: #fff4d6; color: #8a5a00; border-radius: 999px; padding: 3px 10px; }
  h1 { font-size: 20px; margin: 14px 0 6px; }
  p { margin: 0; color: #62627a; font-size: 14px; line-height: 1.5; }
  .accounts { display: grid; gap: 8px; margin: 22px 0; }
  .account { display: flex; gap: 12px; align-items: center; padding: 12px; border: 1px solid #e3e3ea; border-radius: 12px; text-decoration: none; color: inherit; }
  .account:hover { background: #f6f5ff; border-color: #c9c4ff; }
  .avatar { width: 36px; height: 36px; border-radius: 999px; display: grid; place-items: center; background: linear-gradient(120deg, #5b4cf0, #f2784b); color: #fff; font-weight: 600; flex-shrink: 0; }
  .who { display: grid; gap: 1px; font-size: 14px; }
  .who span { color: #62627a; font-size: 13px; }
  .who em { color: #8b8ba0; font-size: 12px; font-style: normal; }
  form { display: grid; gap: 8px; border-top: 1px solid #ececf2; padding-top: 18px; }
  label { font-size: 13px; font-weight: 500; }
  input[type=text], input[type=email] { font: inherit; padding: 9px 11px; border: 1px solid #d9d9e3; border-radius: 9px; }
  button { font: inherit; font-weight: 600; padding: 10px; border: 0; border-radius: 9px; background: #5b4cf0; color: #fff; cursor: pointer; margin-top: 4px; }
  .cancel { display: block; text-align: center; margin-top: 16px; font-size: 13px; color: #62627a; }
</style>
</head>
<body>
<main>
  <span class="tag">Simulador local</span>
  <h1>Continuar con Google</h1>
  <p>Esta pantalla reemplaza a Google mientras desarrollas (GOOGLE_AUTH_MODE=mock). Elige una cuenta de prueba: nada sale de tu computador.</p>
  <div class="accounts">${accounts}</div>
  <form method="get" action="${escape(authorizePath)}">
    ${hidden}
    <label for="name">Otra cuenta: nombre</label>
    <input id="name" name="name" type="text" required maxlength="80" placeholder="Ej: Ana Tejidos">
    <label for="email">Correo</label>
    <input id="email" name="email" type="email" required maxlength="254" placeholder="ana@example.com">
    <button type="submit">Continuar</button>
  </form>
  <a class="cancel" href="${escape(cancelLink)}">Cancelar</a>
</main>
</body>
</html>`
}
