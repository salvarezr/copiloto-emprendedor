import type { MailMessage } from '@copiloto/backend-shared'

const firma = '\n\n—\nCopiloto Emprendedor'

export function verifyEmailMessage (to: string, name: string, link: string): MailMessage {
  return {
    to,
    template: 'verificar_correo',
    subject: 'Confirma tu correo',
    text: `Hola ${name}:\n\nPara terminar de crear tu cuenta, confirma tu correo en este enlace (vale por 24 horas):\n\n${link}\n\nSi no creaste una cuenta, ignora este mensaje.${firma}`
  }
}

export function resetPasswordMessage (to: string, name: string, link: string): MailMessage {
  return {
    to,
    template: 'restablecer_clave',
    subject: 'Restablece tu contraseña',
    text: `Hola ${name}:\n\nRecibimos una solicitud para cambiar tu contraseña. Puedes hacerlo en este enlace (vale por 1 hora):\n\n${link}\n\nSi no fuiste tú, ignora este mensaje: tu contraseña sigue igual.${firma}`
  }
}
