import { Link, useLocation } from 'react-router-dom';
import { CalendarCheck2, ShieldCheck, Home } from 'lucide-react';
import { hasApiConfig, hasGoogleConfig } from '../lib/config';

export default function Navbar() {
  const location = useLocation();
  const isAdmin = location.pathname.startsWith('/admin');
  const configured = hasApiConfig() && hasGoogleConfig();

  return (
    <header className="sticky top-0 z-40 bg-brand-950/95 backdrop-blur-md border-b border-slate-800 text-white shadow-sm">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-3 group">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 via-cyan-400 to-emerald-400 p-0.5 shadow-md shadow-cyan-500/20">
            <div className="w-full h-full bg-brand-950 rounded-[10px] flex items-center justify-center">
              <CalendarCheck2 className="w-5 h-5 text-cyan-400" />
            </div>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display font-bold text-base sm:text-lg tracking-tight text-white">
                RSVP SaaS
              </span>
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                Serverless
              </span>
            </div>
            <p className="text-[11px] text-slate-400 hidden sm:block">
              GitHub Pages • Google SSO • Google Sheets
            </p>
          </div>
        </Link>

        <nav className="flex items-center gap-2">
          {!configured && (
            <span
              title="Missing VITE_API_BASE_URL or VITE_GOOGLE_CLIENT_ID"
              className="hidden md:inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-amber-500/15 text-amber-300 border border-amber-500/30"
            >
              Setup Required
            </span>
          )}
          <Link
            to="/"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              !isAdmin
                ? 'bg-slate-800 text-white'
                : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <Home className="w-4 h-4" />
            <span className="hidden sm:inline">Home</span>
          </Link>
          <Link
            to="/admin"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              isAdmin
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Admin</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
