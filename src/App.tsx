import React, { lazy, Suspense, useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import BottomNav from './components/layout/BottomNav';
import Footer from './components/layout/Footer';
import Navbar from './components/layout/Navbar';
import UpdateBanner from './components/layout/UpdateBanner';
import AnalyticsErrorBoundary from './components/analytics/AnalyticsErrorBoundary';
import { startSessionTracking, trackPageView } from './lib/siteTracking';

import AccountGate from './components/layout/AccountGate';
import { ACCOUNT_NOTICE } from './config/accountPolicy';
const Account = lazy(() => import('./pages/Account'));

const Home = lazy(() => import('./pages/Home'));
const Explore = lazy(() => import('./pages/Explore'));
const Upcoming = lazy(() => import('./pages/Upcoming'));
const Global = lazy(() => import('./pages/Global'));
const Watchlist = lazy(() => import('./pages/Watchlist'));
const MovieDetail = lazy(() => import('./pages/MovieDetail'));
const TVDetail = lazy(() => import('./pages/TVDetail'));
const Download = lazy(() => import('./pages/Download'));
const NotFound = lazy(() => import('./pages/NotFound'));
const Dashboard = lazy(() => import('./pages/Dashboard'));

const RouteLoader: React.FC = () => (
  <div className="flex min-h-[55vh] items-center justify-center px-6">
    <div className="text-center">
      <div className="mx-auto mb-4 h-11 w-11 animate-spin rounded-full border-2 border-white/10 border-t-gold" />
      <p className="text-xs font-black uppercase tracking-[0.28em] text-white/35">
        Loading the next scene
      </p>
    </div>
  </div>
);

const App: React.FC<{ prerenderedPage?: React.ReactNode }> = ({ prerenderedPage }) => {
  const location = useLocation();
  const isDashboard = location.pathname === '/dashboard';

  useEffect(() => {
    trackPageView(`${location.pathname}${location.search}`);
  }, [location.pathname, location.search]);

  useEffect(() => { if (!isDashboard) return startSessionTracking(); }, [isDashboard]);

  return (
    <>
      <div className="app-frame flex min-h-screen flex-col bg-background text-white">
        <div className={`relative z-10 flex min-h-screen flex-col ${isDashboard ? '' : 'lg:ml-[72px]'}`}>
          {!isDashboard && <Navbar />}
          {!isDashboard && <p role="status" className="border-b border-gold/25 bg-gold/10 px-5 py-3 text-sm">{ACCOUNT_NOTICE}</p>}
          <AnimatePresence mode="wait" initial={false}>
            <motion.main
              key={location.pathname}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="flex-1 pb-20 md:pb-0"
            >
              {prerenderedPage ?? <AccountGate><Suspense fallback={<RouteLoader />}>
                <Routes location={location}>
                  <Route path="/" element={<Home />} />
                  <Route path="/account" element={<Account />} />
                  <Route path="/explore" element={<Explore />} />
                  <Route path="/upcoming" element={<Upcoming />} />
                  <Route path="/global" element={<Global />} />
                  <Route path="/watchlist" element={<Watchlist />} />
                  <Route path="/movie/:id" element={<MovieDetail />} />
                  <Route path="/tv/:id" element={<TVDetail />} />
                  <Route path="/download" element={<Download />} />
                  <Route path="/dashboard" element={<AnalyticsErrorBoundary><Dashboard /></AnalyticsErrorBoundary>} />
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </Suspense></AccountGate>}
            </motion.main>
          </AnimatePresence>
           {!isDashboard && <Footer />}
           {!isDashboard && <BottomNav />}
           <UpdateBanner />
         </div>
      </div>
    </>
  );
};

export default App;
