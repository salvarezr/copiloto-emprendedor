import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { MessageSquarePlus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ChatView } from '@/features/copilot/ChatView'
import { copilotApi, copilotKeys } from '@/services/copilot'
import { cn } from '@/lib/utils'

export function ConversationsPage () {
  const queryClient = useQueryClient()
  const [params, setParams] = useSearchParams()
  const selected = params.get('c')
  const { data: conversations, isPending } = useQuery({ queryKey: copilotKeys.conversations, queryFn: copilotApi.conversations })

  const select = (id: string) => setParams({ c: id }, { replace: true })
  const create = useMutation({
    mutationFn: copilotApi.createConversation,
    onSuccess: (c) => { void queryClient.invalidateQueries({ queryKey: copilotKeys.conversations }); select(c.publicId) }
  })
  const remove = useMutation({
    mutationFn: (id: string) => copilotApi.deleteConversation(id),
    onSuccess: (_, id) => {
      toast('Conversación eliminada')
      void queryClient.invalidateQueries({ queryKey: copilotKeys.conversations })
      if (id === selected) setParams({}, { replace: true })
    }
  })

  useEffect(() => {
    if (selected === null && conversations !== undefined && conversations.length > 0) select(conversations[0].publicId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversations, selected])

  return (
    <div className='grid gap-6'>
      <div className='flex flex-wrap items-end justify-between gap-3'>
        <div>
          <h1 className='text-3xl font-semibold tracking-tight'>Conversaciones</h1>
          <p className='text-muted-foreground mt-1'>Tu historial con el copiloto. Recuerda lo importante de tu negocio aunque empieces una conversación nueva.</p>
        </div>
        <Button onClick={() => create.mutate()} disabled={create.isPending}><MessageSquarePlus /> Nueva conversación</Button>
      </div>

      <div className='bg-card grid h-[calc(100svh-15rem)] min-h-[480px] overflow-hidden rounded-2xl border md:grid-cols-[260px_1fr]'>
        <aside className='hidden min-h-0 overflow-y-auto border-r md:block'>
          {isPending && <div className='grid gap-2 p-3'><Skeleton className='h-12' /><Skeleton className='h-12' /></div>}
          <ul className='grid gap-0.5 p-2'>
            {conversations?.map(c => (
              <li key={c.publicId} className='group relative'>
                <button onClick={() => select(c.publicId)} className={cn('w-full rounded-lg px-3 py-2.5 text-left text-sm transition-colors', c.publicId === selected ? 'bg-accent' : 'hover:bg-muted')}>
                  <p className='truncate pr-6 font-medium'>{c.title}</p>
                  <p className='text-muted-foreground text-xs'>{new Date(c.lastMessageAt).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })} · {c.messageCount} mensajes</p>
                </button>
                <button onClick={() => { if (confirm('¿Eliminar esta conversación?')) remove.mutate(c.publicId) }} className='text-muted-foreground hover:text-destructive absolute top-3 right-2 opacity-0 group-hover:opacity-100' aria-label='Eliminar conversación'>
                  <Trash2 className='size-4' />
                </button>
              </li>
            ))}
          </ul>
        </aside>
        <section className='min-h-0'>
          {selected !== null
            ? <ChatView key={selected} conversationId={selected} />
            : !isPending && (
              <div className='flex h-full flex-col items-center justify-center gap-3 p-6 text-center'>
                <p className='text-muted-foreground text-sm'>Aún no conversas con tu copiloto.</p>
                <Button onClick={() => create.mutate()}>Empezar una conversación</Button>
              </div>
              )}
        </section>
      </div>
    </div>
  )
}
