// Plantillas del asistente comercial en modo mock. Solo usan datos del negocio y del producto
// (nombre, descripción, precio guardado). No inventan características ni cifras.

export type ContentType = 'instagram' | 'facebook' | 'whatsapp' | 'descripcion' | 'promocion' | 'cotizacion' | 'respuesta' | 'argumentos'
export type Tone = 'cercano' | 'formal' | 'entusiasta'

export interface ContentData {
  type: ContentType
  tone: Tone
  businessName: string
  comuna: string | null
  product: { name: string, description: string | null, price: number | null } | null
  extra?: string | null
}

const clp = (n: number) => `$${n.toLocaleString('es-CL')}`

export function renderContent (d: ContentData): string {
  const p = d.product
  const name = p?.name ?? 'nuestros productos'
  const desc = p?.description ?? null
  const price = p?.price !== null && p?.price !== undefined ? clp(p.price) : null
  const where = d.comuna !== null ? ` en ${d.comuna}` : ''
  const hi = d.tone === 'formal' ? 'Estimado/a cliente:' : d.tone === 'entusiasta' ? '¡Hola! 🙌' : '¡Hola! 😊'
  const sign = `— ${d.businessName}`

  switch (d.type) {
    case 'instagram':
      return [
        d.tone === 'formal' ? `${name}` : `✨ ${name} ✨`,
        desc ?? `Hecho con dedicación por ${d.businessName}${where}.`,
        price !== null ? `💰 ${price}` : null,
        d.tone === 'formal' ? 'Pedidos por mensaje directo.' : '📩 Escríbenos por DM para pedir el tuyo.',
        `#${d.businessName.replace(/\s+/g, '')} #hechoamano #emprendimientochileno${d.comuna !== null ? ` #${d.comuna.replace(/\s+/g, '').toLowerCase()}` : ''}`
      ].filter(Boolean).join('\n\n')
    case 'facebook':
      return [
        `${hi} En ${d.businessName} tenemos ${name}.`,
        desc,
        price !== null ? `Precio: ${price}.` : null,
        `Hacemos entregas${where}. Escríbenos por mensaje y coordinamos.`
      ].filter(Boolean).join('\n\n')
    case 'whatsapp':
      return `${hi} Te escribo de ${d.businessName}. ${desc !== null ? `Tenemos ${name}: ${desc}` : `Tenemos ${name}.`}${price !== null ? ` Su precio es ${price}.` : ''} ¿Te gustaría que te reserve uno? ${d.tone === 'formal' ? 'Quedo atento/a.' : 'Cualquier duda me dices 😊'}`
    case 'descripcion':
      return [
        `${name}`,
        desc ?? `Producto de ${d.businessName}.`,
        price !== null ? `Precio: ${price}.` : null,
        'Escríbenos para consultar disponibilidad y tiempos de entrega.'
      ].filter(Boolean).join('\n')
    case 'promocion':
      return [
        d.tone === 'formal' ? `Promoción ${d.businessName}` : `🎉 Promoción en ${d.businessName}`,
        `${name}${d.extra !== null && d.extra !== undefined ? `: ${d.extra}` : ': consulta nuestra promoción de esta semana.'}`,
        'Válida hasta agotar stock. Pide la tuya por mensaje.'
      ].join('\n\n')
    case 'cotizacion':
      return [
        `Cotización — ${d.businessName}`,
        `Producto: ${name}`,
        price !== null ? `Valor unitario: ${price}` : 'Valor unitario: [completar]',
        'Cantidad: [completar]',
        'Total: [completar]',
        'Plazo de entrega: [completar]',
        'Forma de pago: [completar]',
        'Esta cotización es válida por 10 días.',
        sign
      ].join('\n')
    case 'respuesta':
      return `${hi} Muchas gracias por escribirnos. ${p !== null ? `Sobre ${name}: ${price !== null ? `su precio es ${price}. ` : ''}` : ''}Cuéntame qué necesitas y te ayudo a coordinar tu pedido${where !== '' ? ` (hacemos entregas${where})` : ''}. ${sign}`
    case 'argumentos':
      return [
        `Por qué elegir ${name}:`,
        '• Hecho por un emprendimiento local, con atención directa.',
        desc !== null ? `• ${desc}` : '• [Agrega aquí lo que hace especial a tu producto]',
        '• Puedes coordinar tu pedido directamente con nosotros.',
        price !== null ? `• Precio claro: ${price}.` : null
      ].filter(Boolean).join('\n')
  }
}
