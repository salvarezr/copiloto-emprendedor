import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useSearchParams } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUp, MailWarning, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useCurrentUser } from '@/features/auth/useAuth'
import { type Message, copilotApi, copilotKeys } from '@/services/copilot'
import { ApiError } from '@/services/http'
import { cn, firstName } from '@/lib/utils'
import { MessageBlocks, RichText } from './Blocks'

const STARTERS = ['¿Cuánto debería cobrar por mi producto?', 'Escríbeme un post para Instagram', '¿Cómo va mi negocio?', '¿Qué podría vender?']

function TypingDots () {
  return (
    <div className='bg-muted flex w-fit gap-1 rounded-2xl rounded-bl-sm px-4 py-3' aria-label='El copiloto está escribiendo'>
      {[0, 1, 2].map(i => (
        <motion.span key={i} className='bg-muted-foreground/60 size-1.5 rounded-full' animate={{ y: [0, -4, 0] }} transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.15 }} />
      ))}
    </div>
  )
}

/** Conversación completa (la usan el panel lateral y la página de Conversaciones). */
export function ChatView ({ conversationId, compact = false }: { conversationId: string, compact?: boolean }) {
  const user = useCurrentUser()
  const queryClient = useQueryClient()
  const location = useLocation()
  const [params] = useSearchParams()
  const [input, setInput] = useState('')
  const [optimistic, setOptimistic] = useState<Message | null>(null)
  const [blockingError, setBlockingError] = useState<ApiError | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const { data, isPending } = useQuery({ queryKey: copilotKeys.conversation(conversationId), queryFn: () => copilotApi.conversation(conversationId) })
  const messages = [...(data?.messages ?? []), ...(optimistic !== null ? [optimistic] : [])]

  const send = useMutation<Awaited<ReturnType<typeof copilotApi.send>>, ApiError, string>({
    mutationFn: text => copilotApi.send(conversationId, text, { path: location.pathname, productId: params.get('producto') ?? params.get('editar') ?? undefined }),
    onMutate: (text) => {
      setBlockingError(null)
      setOptimistic({ publicId: 'tmp', role: 'user', content: text, blocks: [], createdAt: new Date().toISOString(), pending: true })
    },
    onSuccess: (res) => {
      queryClient.setQueryData(copilotKeys.conversation(conversationId), (prev: typeof data) =>
        prev === undefined ? prev : { ...prev, messages: [...prev.messages, res.userMessage, res.assistantMessage] })
      queryClient.setQueryData(copilotKeys.usage, (prev: { credits: unknown } | undefined) => prev === undefined ? prev : { ...prev, credits: res.credits })
      void queryClient.invalidateQueries({ queryKey: copilotKeys.conversations })
    },
    onError: (error, text) => {
      setBlockingError(error)
      setInput(text)
    },
    onSettled: () => setOptimistic(null)
  })

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [messages.length, send.isPending])

  const submit = (text = input) => {
    const clean = text.trim()
    if (clean === '' || send.isPending) return
    setInput('')
    send.mutate(clean)
  }

  const onSuggestion = (text: string) => {
    // "Agregar producto: " se completa en el input en vez de enviarse incompleto.
    if (text.endsWith(': ')) { setInput(text); textareaRef.current?.focus(); return }
    submit(text)
  }

  return (
    <div className='flex h-full min-h-0 flex-col'>
      <div className={cn('flex-1 space-y-4 overflow-y-auto', compact ? 'p-4' : 'p-4 sm:p-6')}>
        {isPending && <div className='grid gap-3'><Skeleton className='h-14 w-3/4' /><Skeleton className='ml-auto h-10 w-1/2' /></div>}

        {!isPending && messages.length === 0 && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className='grid gap-4'>
            <div className='bg-muted max-w-[90%] rounded-2xl rounded-tl-sm px-4 py-3 text-sm leading-relaxed'>
              ¡Hola, {firstName(user.name)}! Soy tu copiloto. Puedo calcular tus precios con tus costos reales, escribir tus publicaciones, revisar cómo va tu negocio y proponerte ideas. ¿Por dónde partimos?
            </div>
            <div className='flex flex-wrap gap-1.5'>
              {STARTERS.map(s => <button key={s} onClick={() => submit(s)} className='bg-card hover:bg-accent rounded-full border px-3 py-1.5 text-xs transition-colors'>{s}</button>)}
            </div>
          </motion.div>
        )}

        <AnimatePresence initial={false}>
          {messages.map(message => (
            <motion.div key={message.publicId} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={cn('grid gap-2', message.role === 'user' && 'justify-items-end')}>
              {message.content !== '' && (
                <div className={cn('max-w-[88%] px-4 py-2.5 text-sm leading-relaxed', message.role === 'user'
                  ? 'bg-primary text-primary-foreground rounded-2xl rounded-br-sm'
                  : 'bg-muted rounded-2xl rounded-bl-sm', message.pending === true && 'opacity-70')}>
                  <RichText text={message.content} />
                </div>
              )}
              {message.blocks.length > 0 && <div className='w-full max-w-[95%]'><MessageBlocks blocks={message.blocks} conversationId={conversationId} onSuggestion={onSuggestion} /></div>}
            </motion.div>
          ))}
        </AnimatePresence>

        {send.isPending && <TypingDots />}

        {blockingError !== null && (
          <div className='rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900'>
            <p className='flex gap-2'><MailWarning className='mt-0.5 size-4 shrink-0' />{blockingError.message}</p>
            {(blockingError.code === 'sin_creditos' || blockingError.code === 'limite_plan') && <Button asChild size='sm' className='mt-2'><Link to='/app/suscripcion'>Ver planes</Link></Button>}
            {blockingError.code === 'sin_emprendimiento' && <Button asChild size='sm' className='mt-2'><Link to='/bienvenida'>Contar de mi emprendimiento</Link></Button>}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <form className='border-t p-3' onSubmit={(e) => { e.preventDefault(); submit() }}>
        <div className='bg-muted/60 focus-within:ring-ring/30 flex items-end gap-2 rounded-xl border p-2 focus-within:ring-[3px]'>
          <textarea
            ref={textareaRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit() } }}
            rows={1}
            maxLength={2000}
            placeholder='Escribe tu pregunta…'
            className='placeholder:text-muted-foreground field-sizing-content max-h-36 min-h-9 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm outline-none'
            aria-label='Mensaje para el copiloto'
          />
          <Button type='submit' size='icon' disabled={input.trim() === '' || send.isPending} aria-label='Enviar'><ArrowUp /></Button>
        </div>
        {!compact && <p className='text-muted-foreground mt-2 flex items-center gap-1 px-1 text-[11px]'><Sparkles className='size-3' /> Las cifras las calcula el sistema con tus datos. Revisa siempre antes de publicar.</p>}
      </form>
    </div>
  )
}
