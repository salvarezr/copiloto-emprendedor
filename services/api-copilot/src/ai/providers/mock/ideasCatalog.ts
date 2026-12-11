// Catálogo de ideas del modo mock. No contiene cifras de mercado inventadas:
// la inversión es un nivel cualitativo y el precio de referencia queda "por investigar".

export interface IdeaTemplate {
  title: string
  what: string
  who: string
  need: string
  investmentLevel: 'baja' | 'media' | 'alta'
  differentiation: string
  validation: string[]
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

const CATALOG: Array<{ keywords: string[], ideas: IdeaTemplate[] }> = [
  {
    keywords: ['vela', 'aroma'],
    ideas: [
      { title: 'Velas aromáticas para regalo', what: 'Velas de soya en frascos reutilizables, con aromas y etiquetas personalizables.', who: 'Personas que buscan regalos para cumpleaños, Día de la Madre o fin de año.', need: 'Un regalo con detalle personal que no sea genérico.', investmentLevel: 'baja', differentiation: 'Personalización (nombre, frase, color) y presentación lista para regalar.', validation: ['Haz 5 velas de muestra con materiales mínimos.', 'Ofrécelas en preventa a 10 conocidos y anota cuántos pagan por adelantado.', 'Publica una foto en Instagram o WhatsApp y cuenta los mensajes de interés durante 7 días.'] },
      { title: 'Kits para hacer velas en casa', what: 'Caja con cera, mechas, aromas e instrucciones para hacer 3 velas.', who: 'Personas que buscan actividades manuales o regalos de experiencia.', need: 'Una actividad entretenida y creativa para hacer en casa o en pareja.', investmentLevel: 'media', differentiation: 'Instrucciones en video cortas y aromas de temporada.', validation: ['Arma 3 kits de prueba y pide a amigos que los usen.', 'Pregúntales qué fue difícil y cuánto pagarían.', 'Ofrécelo en una feria o grupo de Facebook local.'] }
    ]
  },
  {
    keywords: ['reposter', 'torta', 'queque', 'pasteler', 'cocin', 'galleta', 'pan'],
    ideas: [
      { title: 'Tortas y queques por encargo', what: 'Tortas de cumpleaños y queques caseros bajo pedido, con retiro o despacho local.', who: 'Familias de tu comuna que celebran cumpleaños en casa.', need: 'Una torta casera y confiable sin tener que hacerla.', investmentLevel: 'baja', differentiation: 'Sabor casero, decoración temática y entrega puntual.', validation: ['Hornea 2 tortas de muestra y regala porciones a vecinos a cambio de opinión.', 'Ofrece 5 pedidos con precio de lanzamiento y mide cuántos se concretan.', 'Pide a quienes compren que te recomienden en su grupo de WhatsApp.'] },
      { title: 'Cajas de colaciones dulces para oficinas', what: 'Cajas con galletas, brownies y queques en porciones para reuniones.', who: 'Pequeñas oficinas y equipos de trabajo cercanos.', need: 'Algo rico y fácil para reuniones o cumpleaños de oficina.', investmentLevel: 'media', differentiation: 'Pedido simple por WhatsApp y entrega en el horario acordado.', validation: ['Lleva una caja de muestra a 3 oficinas cercanas.', 'Deja tu contacto y ofrece un primer pedido con descuento.', 'Anota cuántas te vuelven a escribir en 2 semanas.'] }
    ]
  },
  {
    keywords: ['tej', 'crochet', 'lana', 'palillo'],
    ideas: [
      { title: 'Prendas tejidas a pedido', what: 'Gorros, bufandas y mantas tejidas a mano en colores a elección.', who: 'Personas que valoran lo hecho a mano y buscan regalos de invierno.', need: 'Prendas únicas y abrigadoras con un toque personal.', investmentLevel: 'baja', differentiation: 'Diseños a pedido y lana de buena calidad.', validation: ['Teje 3 piezas de muestra y fotografíalas bien.', 'Publícalas con "a pedido" y cuenta las consultas.', 'Toma 3 pedidos con abono del 50%.'] },
      { title: 'Amigurumis personalizados', what: 'Muñecos tejidos que replican mascotas o personajes favoritos.', who: 'Personas que buscan un regalo emotivo y original.', need: 'Un recuerdo único de su mascota o persona querida.', investmentLevel: 'baja', differentiation: 'Réplica a partir de una foto.', validation: ['Haz uno de tu propia mascota o de un amigo.', 'Muéstralo en redes y ofrece 3 cupos de lanzamiento.', 'Mide cuántas personas preguntan el precio.'] }
    ]
  },
  {
    keywords: ['cos', 'costura', 'confecci', 'ropa'],
    ideas: [
      { title: 'Arreglos y ajustes de ropa', what: 'Basta, ajustes de cintura, cierres y reparaciones con retiro en tu domicilio.', who: 'Vecinos de tu comuna que no tienen tiempo o máquina.', need: 'Arreglar ropa que quieren seguir usando.', investmentLevel: 'baja', differentiation: 'Rapidez y precio claro por tipo de arreglo.', validation: ['Ofrece el servicio en el grupo de vecinos o junta de vecinos.', 'Haz una lista de precios simple y mide cuántos pedidos llegan en 2 semanas.'] },
      { title: 'Accesorios textiles para el hogar', what: 'Individuales, cojines y bolsas de tela con diseños propios.', who: 'Personas que decoran su casa y buscan algo distinto.', need: 'Decoración original a buen precio.', investmentLevel: 'media', differentiation: 'Telas y diseños de temporada en series cortas.', validation: ['Confecciona una serie corta de 5 piezas.', 'Ofrécelas en una feria y anota qué se vende primero.'] }
    ]
  },
  {
    keywords: ['bisuter', 'joyer', 'aro', 'collar', 'pulsera'],
    ideas: [
      { title: 'Bisutería hecha a mano', what: 'Aros, collares y pulseras con piedras, mostacillas o materiales naturales.', who: 'Mujeres jóvenes que compran por Instagram.', need: 'Accesorios distintos a los de tiendas masivas.', investmentLevel: 'baja', differentiation: 'Colecciones cortas y empaque de regalo.', validation: ['Haz 10 piezas de una mini colección.', 'Publícalas con fotos en fondo neutro y mide consultas en 7 días.', 'Prueba una feria pequeña y anota cuáles se venden.'] }
    ]
  },
  {
    keywords: ['ceram', 'greda', 'arcilla'],
    ideas: [
      { title: 'Piezas de cerámica utilitaria', what: 'Tazas, platos y maceteros hechos a mano.', who: 'Personas que valoran el diseño artesanal para su casa.', need: 'Objetos únicos para el día a día.', investmentLevel: 'media', differentiation: 'Esmaltes propios y piezas irrepetibles.', validation: ['Produce una tanda corta y fotografíala.', 'Ofrece preventa con fecha de entrega.', 'Pregunta a tus primeros clientes qué pieza les gustaría.'] },
      { title: 'Talleres de cerámica', what: 'Clases grupales de 2 horas para principiantes.', who: 'Adultos que buscan una actividad relajante.', need: 'Aprender algo nuevo y desconectarse.', investmentLevel: 'media', differentiation: 'Grupos pequeños y la pieza terminada incluida.', validation: ['Organiza un taller piloto con 4 conocidos.', 'Pide opinión y si lo recomendarían.', 'Abre un segundo cupo pagado.'] }
    ]
  },
  {
    keywords: ['jabon', 'cosmet', 'crema', 'natural'],
    ideas: [
      { title: 'Jabones y cosmética natural', what: 'Jabones artesanales, bálsamos y sales de baño con ingredientes naturales.', who: 'Personas que prefieren productos naturales y regalos de autocuidado.', need: 'Cuidado personal con ingredientes simples.', investmentLevel: 'media', differentiation: 'Ingredientes declarados y presentación cuidada.', validation: ['Antes de vender, revisa los requisitos sanitarios aplicables a cosméticos.', 'Haz una tanda de prueba y regálala a 5 personas a cambio de opinión.', 'Ofrece packs de regalo en preventa.'] }
    ]
  },
  {
    keywords: ['carpinter', 'madera', 'mueble'],
    ideas: [
      { title: 'Muebles pequeños a medida', what: 'Repisas, veladores y organizadores de madera a medida.', who: 'Personas que viven en departamentos y necesitan aprovechar espacio.', need: 'Muebles que calcen exacto en su espacio.', investmentLevel: 'alta', differentiation: 'Diseño a medida con plazos claros.', validation: ['Haz una pieza para tu casa y fotografíala.', 'Ofrece 3 cotizaciones gratuitas en tu comuna.', 'Concreta un primer pedido con abono.'] }
    ]
  },
  {
    keywords: ['foto'],
    ideas: [
      { title: 'Fotografía de productos para emprendedores', what: 'Sesiones de fotos simples para catálogos de Instagram.', who: 'Otros emprendedores de tu zona.', need: 'Mejores fotos para vender más por redes.', investmentLevel: 'baja', differentiation: 'Paquete rápido con fotos listas para publicar.', validation: ['Haz una sesión gratis a 2 emprendedores a cambio de testimonio.', 'Publica el antes y después.', 'Ofrece un paquete de lanzamiento.'] }
    ]
  },
  {
    keywords: ['clase', 'ensen', 'profe'],
    ideas: [
      { title: 'Clases particulares', what: 'Clases de apoyo escolar o de lo que domines, presenciales u online.', who: 'Familias y estudiantes de tu comuna.', need: 'Apoyo personalizado para aprender.', investmentLevel: 'baja', differentiation: 'Horarios flexibles y seguimiento del avance.', validation: ['Ofrece una primera clase de prueba a 3 familias.', 'Pregunta si continuarían y con qué frecuencia.'] }
    ]
  }
]

const GENERIC: IdeaTemplate[] = [
  { title: 'Taller de lo que sabes hacer', what: 'Enseñar en grupos pequeños una habilidad que dominas.', who: 'Personas de tu comuna que quieren aprender algo práctico.', need: 'Aprender con alguien cercano y en grupos pequeños.', investmentLevel: 'baja', differentiation: 'Experiencia práctica: cada persona se lleva lo que hizo.', validation: ['Organiza una sesión piloto con 3 a 5 conocidos.', 'Pide opinión y pregunta cuánto pagarían.', 'Abre un segundo cupo pagado.'] },
  { title: 'Servicio a domicilio en tu barrio', what: 'Un servicio práctico basado en tus habilidades, en tu comuna.', who: 'Vecinos con poco tiempo.', need: 'Resolver algo cotidiano sin moverse de casa.', investmentLevel: 'baja', differentiation: 'Cercanía, puntualidad y precios claros.', validation: ['Ofrécelo en el grupo de vecinos.', 'Mide cuántos pedidos llegan en 2 semanas.'] }
]

export function pickIdeas (skills: string[], max = 4): IdeaTemplate[] {
  const text = norm(skills.join(' '))
  const matched = CATALOG.filter(entry => entry.keywords.some(k => text.includes(k))).flatMap(entry => entry.ideas)
  const unique = [...new Map([...matched, ...GENERIC].map(i => [i.title, i])).values()]
  return unique.slice(0, max)
}
