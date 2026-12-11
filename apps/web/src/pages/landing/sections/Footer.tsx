import { Link } from 'react-router'
import { Logo } from '@/components/brand/Logo'

export function Footer () {
  return (
    <footer className='border-t'>
      <div className='text-muted-foreground mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 text-sm sm:flex-row sm:items-center'>
        <Logo />
        <nav className='flex flex-wrap gap-x-6 gap-y-2 sm:ml-auto'>
          <a href='#como-funciona' className='hover:text-foreground'>Cómo funciona</a>
          <a href='#planes' className='hover:text-foreground'>Planes</a>
          <Link to='/ingresar' className='hover:text-foreground'>Ingresar</Link>
        </nav>
        <p>© {new Date().getFullYear()} Copiloto Emprendedor · Hecho en Chile</p>
      </div>
    </footer>
  )
}
