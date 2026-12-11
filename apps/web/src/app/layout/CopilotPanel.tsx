import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { Maximize2, Plus, Sparkles, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ChatView } from '@/features/copilot/ChatView'
import { useBusiness } from '@/services/business'
import { copilotApi, copilotKeys } from '@/services/copilot'

interface CopilotPanelProps {
  open: boolean
  onClose: () => void
}

const STORAGE_KEY = 'copiloto.conversacion'
const readStored = (): string | null => { try { return localStorage.getItem(STORAGE_KEY) } catch { return null } }
const store = (id: string) => { try { localStorage.setItem(STORAGE_KEY, id) } catch { /* sin almacenamiento: no importa */ } }

/** Panel lateral del copiloto: sigue la última conversación y sabe en qué pantalla estás. */
export function CopilotPanel ({ open, onClose }: CopilotPanelProps) {
  const queryClient = useQueryClient()
  const { data: business } = useBusiness()
  const hasBusiness = business !== null && business !== undefined
  const [conversationId, setConversationId] = useState<string | null>(readStored)
  const { data: conversations } = useQuery({ queryKey: copilotKeys.conversations, queryFn: copilotApi.conversations, enabled: open && hasBusiness })
  const { data: usage } = useQuery({ queryKey: copilotKeys.usage, queryFn: copilotApi.usage, enabled: open && hasBusiness })

  const creating = useRef(false)
  const create = useMutation({
    mutationFn: copilotApi.createConversation,
    onMutate: () => { creating.current = true },
    onSuccess: (c) => { setConversationId(c.publicId); store(c.publicId); void queryClient.invalidateQueries({ queryKey: copilotKeys.conversations }) },
    onSettled: () => { creating.current = false }
  })

  // Si la conversación guardada ya no existe, usar la más reciente o crear una.
  useEffect(() => {
    if (!open || !hasBusiness || conversations === undefined || creating.current) return
    if (conversationId !== null && conversations.some(c => c.publicId === conversationId)) return
    if (conversations.length > 0) { setConversationId(conversations[0].publicId); store(conversations[0].publicId) } else create.mutate()
  }, [open, hasBusiness, conversations, conversationId, create])

  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.aside
          key='copilot'
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 24 }}
          transition={{ type: 'spring', stiffness: 400, damping: 40 }}
          className='bg-card fixed inset-0 z-50 flex flex-col border-l xl:sticky xl:top-0 xl:z-auto xl:h-svh xl:w-[400px] xl:shrink-0'
          aria-label='Copiloto'
        >
          <div className='flex h-14 shrink-0 items-center gap-2 border-b px-4'>
            <span className='bg-gradient-brand flex size-7 items-center justify-center rounded-lg text-white'><Sparkles className='size-3.5' /></span>
            <p className='font-medium'>Copiloto</p>
            {usage !== undefined && (
              <span className='bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-[11px]' title='Consultas usadas este mes'>
                {usage.credits.used}/{usage.credits.limit}
              </span>
            )}
            <div className='ml-auto flex items-center'>
              <Button variant='ghost' size='icon' onClick={() => create.mutate()} disabled={create.isPending || !hasBusiness} aria-label='Nueva conversación' title='Nueva conversación'><Plus /></Button>
              {conversationId !== null && <Button asChild variant='ghost' size='icon' aria-label='Abrir en pantalla completa' title='Pantalla completa'><Link to={`/app/conversaciones?c=${conversationId}`}><Maximize2 /></Link></Button>}
              <Button variant='ghost' size='icon' onClick={onClose} aria-label='Cerrar copiloto'><X /></Button>
            </div>
          </div>

          <div className='min-h-0 flex-1'>
            {!hasBusiness
              ? (
                <div className='p-6 text-sm'>
                  <p>Para ayudarte, primero necesito conocer tu emprendimiento.</p>
                  <Button asChild size='sm' className='mt-3'><Link to='/bienvenida'>Comenzar</Link></Button>
                </div>
                )
              : conversationId === null
                ? <div className='p-4'><Skeleton className='h-16' /></div>
                : <ChatView key={conversationId} conversationId={conversationId} compact />}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  )
}
