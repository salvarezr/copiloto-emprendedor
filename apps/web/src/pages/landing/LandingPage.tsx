import { ScrollProgress } from './sections/ScrollProgress'
import { LandingNav } from './sections/LandingNav'
import { Hero } from './sections/Hero'
import { TwoPaths } from './sections/TwoPaths'
import { StoryScroll } from './sections/StoryScroll'
import { Principles } from './sections/Principles'
import { ContentRail } from './sections/ContentRail'
import { Plans } from './sections/Plans'
import { FinalCta } from './sections/FinalCta'
import { Footer } from './sections/Footer'

/** One-page animada: cada sección reacciona al scroll. */
export function LandingPage () {
  return (
    <div className='overflow-x-clip'>
      <ScrollProgress />
      <LandingNav />
      <main>
        <Hero />
        <TwoPaths />
        <StoryScroll />
        <Principles />
        <ContentRail />
        <Plans />
        <FinalCta />
      </main>
      <Footer />
    </div>
  )
}
