import React, { Suspense, lazy } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Toaster } from 'sonner';
import './index.css';
import { TooltipProvider } from './components/ui/Tooltip.jsx';
import Landing from './pages/Landing.jsx';
const AppLayout = lazy(() => import('./pages/app/AppLayout.jsx'));
const Overview = lazy(() => import('./pages/app/Overview.jsx'));
const Upload = lazy(() => import('./pages/app/Upload.jsx'));
const Queue = lazy(() => import('./pages/app/Queue.jsx'));
const Review = lazy(() => import('./pages/app/Review.jsx'));
const Vendors = lazy(() => import('./pages/app/Vendors.jsx'));
const Settings = lazy(() => import('./pages/app/Settings.jsx'));
import NotFound from './pages/NotFound.jsx';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <TooltipProvider>
      <BrowserRouter>
        <Suspense fallback={<div className="h-[3px] w-full bg-mist"><div className="h-full w-1/3 bg-grape animate-pulse" /></div>}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/app" element={<AppLayout />}>
            <Route index element={<Overview />} />
            <Route path="upload" element={<Upload />} />
            <Route path="invoices" element={<Queue />} />
            <Route path="invoices/:id" element={<Review />} />
            <Route path="vendors" element={<Vendors />} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<NotFound inApp />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
      </BrowserRouter>
      <Toaster
        position="bottom-right"
        toastOptions={{
          unstyled: true,
          classNames: {
            toast: 'flex items-start gap-3 w-[360px] max-w-[calc(100vw-32px)] bg-grape-ink text-paper px-4 py-3 text-[14px] border-l-4 border-mist',
            title: 'font-semibold',
            description: 'text-paper/80 text-[13px] mt-0.5',
            error: 'border-l-[#EBA59E]',
          },
        }}
      />
    </TooltipProvider>
  </React.StrictMode>,
);
