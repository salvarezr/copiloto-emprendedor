import { type ReactNode, useEffect, useMemo, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Navigate, useNavigate, useSearchParams } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Loader2, Rocket, Sparkles, Store } from 'lucide-react'
import { toast } from 'sonner'
import { Logo } from '@/components/brand/Logo'
import { FullScreenLoader } from '@/components/brand/FullScreenLoader'
import { ChipSelect } from '@/components/form/ChipSelect'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useCurrentUser } from '@/features/auth/useAuth'
import { REGIONS, businessApi, businessKey, useBusiness } from '@/services/business'
import type { ApiError } from '@/services/http'
import { cn, firstName, formatCLP } from '@/lib/utils'

type Path = 'A' | 'B'

interface Answers {
  // Camino A
  skills: string[]
  interests: string[]
  resources: string
  weeklyHours: number
  budgetClp: number
  sellPreference: 'online' | 'presencial' | 'ambos'
  ideaName: string
  // Camino B
  businessName: string
  category: string[]
  whatYouSell: string
  channels: string[]
  targetCustomer: string
  monthlyUnits: string
  // Ambos
  comuna: string
  region: string
}

const initial: Answers = {
  skills: [], interests: [], resources: '', weeklyHours: 10, budgetClp: 100000, sellPreference: 'ambos', ideaName: '',
  businessName: '', category: [], whatYouSell: '', channels: [], targetCustomer: '', monthlyUnits: '', comuna: '', region: ''
}

interface Step {
  id: string
  title: string
  subtitle?: string
  optional?: boolean
  valid: (a: Answers) => boolean
  render: (a: Answers, set: (patch: Partial<Answers>) => void) => ReactNode
}

const SKILLS = ['Cocinar', 'Repostería', 'Hacer velas', 'Jabones y cosmética natural', 'Tejer', 'Coser', 'Bisutería', 'Cerámica', 'Carpintería', 'Fotografía', 'Diseño gráfico', 'Maquillaje', 'Peluquería', 'Clases particulares', 'Jardinería']
const INTERESTS = ['Lo artesanal', 'Lo saludable', 'Moda', 'Decoración', 'Mascotas', 'Niños', 'Regalos', 'Medio ambiente', 'Tecnología', 'Belleza']
const CATEGORIES = ['Repostería y alimentos', 'Ropa y accesorios', 'Velas y aromas', 'Cosmética natural', 'Decoración', 'Muebles', 'Joyería y bisutería', 'Servicios', 'Mascotas', 'Arte y regalos']
const CHANNELS = ['Instagram', 'WhatsApp', 'Facebook', 'Ferias', 'Mercado Libre', 'Tienda propia', 'Página web', 'Boca a boca']

const LocationStep = (a: Answers, set: (patch: Partial<Answers>) => void) => (
  <div className='grid gap-4 sm:grid-cols-2'>
    <label className='grid gap-2 text-sm font-medium'>Comuna
      <Input value={a.comuna} onChange={e => set({ comuna: e.target.value })} placeholder='Ej: Ñuñoa' maxLength={80} />
    </label>
    <label className='grid gap-2 text-sm font-medium'>Región
      <select value={a.region} onChange={e => set({ region: e.target.value })} className='border-input bg-card h-10 rounded-md border px-3 text-sm'>
        <option value=''>Elige una región</option>
        {REGIONS.map(r => <option key={r} value={r}>{r}</option>)}
      </select>
    </label>
  </div>
)

const stepsA: Step[] = [
  {
    id: 'skills', title: '¿Qué sabes hacer?', subtitle: 'Elige todo lo que aplique o escribe lo tuyo. No tiene que ser algo "profesional".',
    valid: a => a.skills.length > 0,
    render: (a, set) => <ChipSelect options={SKILLS} value={a.skills} onChange={skills => set({ skills })} customPlaceholder='Otra habilidad…' />
  },
  {
    id: 'interests', title: '¿Qué te gusta o te interesa?', subtitle: 'Nos ayuda a proponerte ideas que disfrutes.', optional: true,
    valid: () => true,
    render: (a, set) => <ChipSelect options={INTERESTS} value={a.interests} onChange={interests => set({ interests })} customPlaceholder='Otro interés…' />
  },
  {
    id: 'resources', title: '¿Con qué herramientas o recursos cuentas?', subtitle: 'Ej: horno, máquina de coser, auto, un espacio en tu casa…', optional: true,
    valid: () => true,
    render: (a, set) => <Textarea value={a.resources} onChange={e => set({ resources: e.target.value })} rows={4} maxLength={500} placeholder='Tengo un horno grande y…' />
  },
  {
    id: 'time', title: '¿Cuánto tiempo a la semana le puedes dedicar?',
    valid: a => a.weeklyHours >= 1,
    render: (a, set) => (
      <div>
        <p className='text-5xl font-semibold tracking-tight'>{a.weeklyHours} <span className='text-muted-foreground text-2xl font-normal'>horas</span></p>
        <input type='range' min={1} max={60} value={a.weeklyHours} onChange={e => set({ weeklyHours: Number(e.target.value) })} className='accent-primary mt-6 w-full' aria-label='Horas a la semana' />
        <div className='text-muted-foreground mt-1 flex justify-between text-xs'><span>1 h</span><span>60 h</span></div>
      </div>
    )
  },
  {
    id: 'budget', title: '¿Cuánto podrías invertir para partir?', subtitle: 'Una cifra aproximada. Te propondremos ideas que calcen con tu presupuesto.',
    valid: a => a.budgetClp >= 0,
    render: (a, set) => (
      <div className='grid gap-4'>
        <div className='flex flex-wrap gap-2'>
          {[0, 50000, 100000, 300000, 500000, 1000000].map(v => (
            <button key={v} type='button' onClick={() => set({ budgetClp: v })}
              className={cn('rounded-full border px-3.5 py-2 text-sm', a.budgetClp === v ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-accent')}>
              {v === 0 ? 'Nada por ahora' : formatCLP(v)}
            </button>
          ))}
        </div>
        <label className='grid max-w-xs gap-2 text-sm font-medium'>Otro monto
          <Input inputMode='numeric' value={a.budgetClp === 0 ? '' : a.budgetClp.toLocaleString('es-CL')}
            onChange={e => set({ budgetClp: Number(e.target.value.replace(/\D/g, '').slice(0, 9) || 0) })} placeholder='$' />
        </label>
      </div>
    )
  },
  {
    id: 'sell', title: '¿Cómo te gustaría vender?',
    valid: () => true,
    render: (a, set) => (
      <div className='grid gap-3 sm:grid-cols-3'>
        {([['online', 'Por internet', 'Redes sociales, WhatsApp, marketplaces'], ['presencial', 'En persona', 'Ferias, a conocidos, local'], ['ambos', 'Ambas', 'Lo que funcione mejor']] as const).map(([value, label, hint]) => (
          <button key={value} type='button' onClick={() => set({ sellPreference: value })}
            className={cn('rounded-xl border p-4 text-left transition-colors', a.sellPreference === value ? 'border-primary bg-accent' : 'bg-card hover:bg-accent/50')}>
            <p className='font-medium'>{label}</p>
            <p className='text-muted-foreground mt-1 text-xs'>{hint}</p>
          </button>
        ))}
      </div>
    )
  },
  { id: 'location', title: '¿Dónde estás?', subtitle: 'Para considerar tu mercado local.', optional: true, valid: () => true, render: LocationStep },
  {
    id: 'name', title: '¿Ya tienes un nombre en mente?', subtitle: 'Si no, déjalo en blanco: lo puedes cambiar cuando quieras.', optional: true,
    valid: () => true,
    render: (a, set) => <Input value={a.ideaName} onChange={e => set({ ideaName: e.target.value })} maxLength={120} placeholder='Ej: Velas Luna' className='h-12 text-lg' />
  }
]

const stepsB: Step[] = [
  {
    id: 'businessName', title: '¿Cómo se llama tu emprendimiento?',
    valid: a => a.businessName.trim().length >= 2,
    render: (a, set) => <Input autoFocus value={a.businessName} onChange={e => set({ businessName: e.target.value })} maxLength={120} placeholder='Ej: Dulce Rosa' className='h-12 text-lg' />
  },
  {
    id: 'category', title: '¿De qué rubro es?',
    valid: a => a.category.length > 0,
    render: (a, set) => <ChipSelect options={CATEGORIES} value={a.category} multiple={false} onChange={category => set({ category })} customPlaceholder='Otro rubro…' />
  },
  {
    id: 'whatYouSell', title: '¿Qué vendes?', subtitle: 'Cuéntalo como se lo contarías a un cliente.',
    valid: a => a.whatYouSell.trim().length >= 5,
    render: (a, set) => <Textarea value={a.whatYouSell} onChange={e => set({ whatYouSell: e.target.value })} rows={4} maxLength={1000} placeholder='Tortas y queques por encargo para cumpleaños…' />
  },
  {
    id: 'channels', title: '¿Dónde vendes hoy?', optional: true,
    valid: () => true,
    render: (a, set) => <ChipSelect options={CHANNELS} value={a.channels} onChange={channels => set({ channels })} customPlaceholder='Otro canal…' />
  },
  {
    id: 'targetCustomer', title: '¿Quién te compra?', subtitle: 'Edad, tipo de persona, para qué lo compran… Lo que sepas.', optional: true,
    valid: () => true,
    render: (a, set) => <Textarea value={a.targetCustomer} onChange={e => set({ targetCustomer: e.target.value })} rows={3} maxLength={500} placeholder='Mamás de 30 a 45 años que celebran cumpleaños en casa' />
  },
  {
    id: 'monthlyUnits', title: '¿Cuántas unidades vendes al mes, más o menos?', subtitle: 'Sirve para repartir tus gastos fijos en cada producto.', optional: true,
    valid: () => true,
    render: (a, set) => <Input inputMode='numeric' value={a.monthlyUnits} onChange={e => set({ monthlyUnits: e.target.value.replace(/\D/g, '').slice(0, 7) })} placeholder='Ej: 40' className='h-12 max-w-xs text-lg' />
  },
  { id: 'location', title: '¿Dónde está tu emprendimiento?', optional: true, valid: () => true, render: LocationStep }
]

function toPayload (path: Path, a: Answers) {
  const location = { comuna: a.comuna || undefined, region: a.region || undefined }
  if (path === 'A') {
    return {
      path, name: a.ideaName || undefined, skills: a.skills, interests: a.interests, resources: a.resources || undefined,
      weeklyHours: a.weeklyHours, budgetClp: a.budgetClp, sellPreference: a.sellPreference, ...location
    } as const
  }
  return {
    path, businessName: a.businessName, category: a.category[0] ?? '', whatYouSell: a.whatYouSell, channels: a.channels,
    targetCustomer: a.targetCustomer || undefined, monthlyUnits: a.monthlyUnits === '' ? null : Number(a.monthlyUnits), ...location
  } as const
}

export function OnboardingPage () {
  const user = useCurrentUser()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [params] = useSearchParams()
  const { data: business, isPending } = useBusiness()
  const preset = params.get('camino')
  const [path, setPath] = useState<Path | null>(preset === 'A' || preset === 'B' ? preset : null)
  const [index, setIndex] = useState(0)
  const [direction, setDirection] = useState(1)
  const [answers, setAnswers] = useState<Answers>(initial)
  const steps = useMemo(() => (path === 'A' ? stepsA : path === 'B' ? stepsB : []), [path])
  const step = steps[index]

  const submit = useMutation<unknown, ApiError>({
    mutationFn: () => businessApi.onboarding(toPayload(path!, answers)),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: businessKey })
      navigate('/app?listo=1', { replace: true })
    },
    onError: error => toast.error(error.message)
  })

  const set = (patch: Partial<Answers>) => setAnswers(prev => ({ ...prev, ...patch }))
  const next = () => {
    if (step === undefined || !step.valid(answers)) return
    if (index === steps.length - 1) return submit.mutate()
    setDirection(1)
    setIndex(i => i + 1)
  }
  const back = () => {
    setDirection(-1)
    if (index === 0) { setPath(null); return }
    setIndex(i => i - 1)
  }

  useEffect(() => {
    // Enter avanza (salvo en textos largos y botones; el input de chips detiene su propio Enter).
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLButtonElement) return
      next()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (isPending) return <FullScreenLoader />
  if (business !== null && business !== undefined) return <Navigate to='/app' replace />

  const progress = path === null ? 0 : ((index + 1) / (steps.length + 1)) * 100

  return (
    <div className='flex min-h-svh flex-col'>
      <header className='flex h-16 items-center gap-4 px-4 sm:px-8'>
        <Logo to='/app' />
        <div className='bg-muted ml-auto h-1.5 w-32 overflow-hidden rounded-full sm:w-56'>
          <motion.div className='bg-gradient-brand h-full' animate={{ width: `${progress}%` }} transition={{ ease: [0.22, 1, 0.36, 1], duration: 0.5 }} />
        </div>
      </header>

      <main className='flex flex-1 items-center justify-center px-4 py-10'>
        <div className='w-full max-w-2xl'>
          <AnimatePresence mode='wait' custom={direction}>
            {path === null
              ? (
                <motion.div key='paths' initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}>
                  <p className='text-primary flex items-center gap-2 text-sm font-medium'><Sparkles className='size-4' /> Hola, {firstName(user.name)}</p>
                  <h1 className='mt-3 text-3xl font-semibold tracking-tight sm:text-4xl'>¿En qué etapa estás?</h1>
                  <p className='text-muted-foreground mt-2'>Así el copiloto sabe por dónde partir contigo.</p>
                  <div className='mt-8 grid gap-4 sm:grid-cols-2'>
                    {([['A', Rocket, 'Quiero comenzar', 'Tengo habilidades o ideas, pero aún no vendo.'], ['B', Store, 'Ya tengo un emprendimiento', 'Ya vendo y quiero ordenar mis números y crecer.']] as const).map(([value, Icon, title, text]) => (
                      <motion.button key={value} type='button' whileHover={{ y: -4 }} whileTap={{ scale: 0.98 }}
                        onClick={() => { setDirection(1); setPath(value); setIndex(0) }}
                        className='bg-card hover:border-primary/50 rounded-2xl border p-6 text-left shadow-sm transition-colors'>
                        <span className='bg-accent text-accent-foreground flex size-10 items-center justify-center rounded-xl'><Icon className='size-5' /></span>
                        <p className='mt-5 text-lg font-semibold'>{title}</p>
                        <p className='text-muted-foreground mt-1 text-sm'>{text}</p>
                      </motion.button>
                    ))}
                  </div>
                </motion.div>
                )
              : step !== undefined && (
                <motion.div
                  key={`${path}-${step.id}`}
                  custom={direction}
                  initial={{ opacity: 0, x: direction * 60 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: direction * -60 }}
                  transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                >
                  <p className='text-muted-foreground text-sm'>Pregunta {index + 1} de {steps.length}{step.optional === true && ' · opcional'}</p>
                  <h1 className='mt-2 text-3xl font-semibold tracking-tight text-balance sm:text-4xl'>{step.title}</h1>
                  {step.subtitle !== undefined && <p className='text-muted-foreground mt-2'>{step.subtitle}</p>}
                  <div className='mt-8'>{step.render(answers, set)}</div>
                </motion.div>
                )}
          </AnimatePresence>

          {path !== null && step !== undefined && (
            <div className='mt-10 flex items-center gap-3'>
              <Button variant='ghost' onClick={back} disabled={submit.isPending}><ArrowLeft /> Atrás</Button>
              <div className='ml-auto flex items-center gap-2'>
                {step.optional === true && !submit.isPending && index < steps.length - 1 && (
                  <Button variant='ghost' onClick={() => { setDirection(1); setIndex(i => i + 1) }}>Omitir</Button>
                )}
                <Button size='lg' variant={index === steps.length - 1 ? 'brand' : 'default'} onClick={next} disabled={!step.valid(answers) || submit.isPending}>
                  {submit.isPending && <Loader2 className='animate-spin' />}
                  {index === steps.length - 1 ? 'Listo, empecemos' : 'Continuar'}
                  {!submit.isPending && <ArrowRight />}
                </Button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
