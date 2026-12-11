import { env } from '../config/env'
import { execute } from '../db/pool'
import { logger } from '../log/logger'

export interface MailMessage {
  to: string
  subject: string
  text: string
  template: string
}

export interface MailProvider {
  readonly name: string
  send: (message: MailMessage) => Promise<void>
}

/**
 * Mock local: no envía nada. Muestra el correo en la consola de api-core
 * y lo guarda en `outbox_emails` para revisarlo desde el admin.
 */
class ConsoleMailProvider implements MailProvider {
  readonly name = 'console'

  async send (message: MailMessage): Promise<void> {
    await execute(
      'INSERT INTO outbox_emails (to_email, subject, template, body_text, provider, status) VALUES (?, ?, ?, ?, ?, ?)',
      [message.to, message.subject, message.template, message.text, this.name, 'enviado']
    )
    if (!env.mailSilent) {
      const line = '─'.repeat(60)
      console.log(`\n${line}\n📧 CORREO (mock) para ${message.to}\nAsunto: ${message.subject}\n\n${message.text}\n${line}\n`)
    }
  }
}

let provider: MailProvider | null = null

export function getMailer (): MailProvider {
  if (provider === null) {
    switch (env.mailProvider) {
      case 'console':
        provider = new ConsoleMailProvider()
        break
      default:
        // SES se implementa en la Fase 7. Nunca fallar en silencio.
        throw new Error(`MAIL_PROVIDER "${env.mailProvider}" no está implementado todavía`)
    }
  }
  return provider
}

/** El envío de correo nunca debe tumbar el flujo principal (ej. registro). */
export async function sendMailSafe (message: MailMessage): Promise<void> {
  try {
    await getMailer().send(message)
  } catch (err) {
    logger.error('No se pudo enviar el correo', { err, template: message.template })
  }
}
