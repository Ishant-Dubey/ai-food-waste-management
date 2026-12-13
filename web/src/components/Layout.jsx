import { useLocation } from 'react-router-dom';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { ChatDrawer } from './chat/ChatDrawer';
import { AmbientCanopyField } from './AmbientCanopyField';

export function Layout({ children }) {
  const { pathname } = useLocation();
  const isLanding = pathname === '/';
  const isAuthRoute = pathname === '/login' || pathname === '/signup';

  return (
    <div className="relative flex min-h-screen w-full flex-col overflow-x-clip bg-[#080A07] text-[#F4F6EF]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-full focus:bg-[#C6FA32] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-[#080A07] focus:shadow-lg"
      >
        Skip to main content
      </a>

      {!isLanding && !isAuthRoute && (
        <div
          className="pointer-events-none fixed inset-x-0 top-0 z-0 h-96 bg-[radial-gradient(ellipse_55%_60%_at_50%_0%,rgba(198,250,50,0.045),transparent_72%)]"
          aria-hidden="true"
        >
          <AmbientCanopyField density={26} className="opacity-60" />
        </div>
      )}

      {!isAuthRoute && <Navbar />}
      <main id="main-content" tabIndex={-1} className="relative z-10 flex-1 outline-none">
        {children}
      </main>
      {!isAuthRoute && <Footer />}
      {!isAuthRoute && <ChatDrawer />}
    </div>
  );
}
