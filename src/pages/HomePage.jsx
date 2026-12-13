import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarCheck2, Database, Lock, ShieldCheck, Sparkles } from 'lucide-react';
import { hasApiConfig, hasGoogleConfig } from '../lib/config';
import { slugifyEventId } from '../lib/calendar';

export default function HomePage() {
  const [eventSlug, setEventSlug] = useState('');
  const navigate = useNavigate();

  function handleLookup(e) {
    e.preventDefault();
    const clean = slugifyEventId(eventSlug);
    if (clean) {
      navigate(`/event/${clean}`);
    }
  }

  return (
    <div className="bg-tech-grid">
      <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
        <div className="text-center max-w-3xl mx-auto space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            Zero-Cost Serverless Multi-Event RSVP
          </div>

          <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900">
            Manage Events &amp; RSVPs{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-cyan-500">
              Without a Server
            </span>
          </h1>

          <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
            Create multiple events, choose Google SSO or Email-only guest RSVPs, and sync every
            response directly to Google Sheets via a secure Google Apps Script API.
          </p>

          {(!hasApiConfig() || !hasGoogleConfig()) && (
            <div className="max-w-xl mx-auto bg-amber-50 border border-amber-200 rounded-2xl p-4 text-left text-xs sm:text-sm text-amber-800 space-y-1">
              <p className="font-semibold">Backend / Auth Secret Not Configured</p>
              <p>
                Missing GitHub Repository Secret{!hasApiConfig() && !hasGoogleConfig() ? 's' : ''}:{' '}
                {!hasApiConfig() && (
                  <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">VITE_API_BASE_URL</code>
                )}
                {!hasApiConfig() && !hasGoogleConfig() && ' and '}
                {!hasGoogleConfig() && (
                  <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">VITE_GOOGLE_CLIENT_ID</code>
                )}
                .
              </p>
              {!hasApiConfig() && (
                <p className="text-xs text-amber-700">
                  Deploy <code className="font-mono">backend/Code.gs</code> as a Google Apps Script Web App and save its URL as <code className="font-mono">VITE_API_BASE_URL</code> in GitHub Actions Secrets, then re-run the deploy workflow.
                </p>
              )}
            </div>
          )}

          {/* Quick Event Lookup */}
          <form
            onSubmit={handleLookup}
            className="max-w-md mx-auto flex flex-col sm:flex-row gap-2.5 pt-2"
          >
            <input
              type="text"
              value={eventSlug}
              onChange={(e) => setEventSlug(e.target.value)}
              placeholder="Enter event ID (e.g. tech-summit-2026)"
              className="flex-1 px-4 py-3 rounded-xl border border-slate-300 bg-white shadow-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-sm"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition-colors"
            >
              Open Event
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="pt-2">
            <Link
              to="/admin"
              className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-blue-600 transition-colors"
            >
              <ShieldCheck className="w-4 h-4" />
              Organizer? Go to Admin Dashboard &rarr;
            </Link>
          </div>
        </div>

        {/* Architecture Highlights */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mt-16">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-2.5">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <h3 className="font-display font-bold text-slate-900">Flexible Auth Modes</h3>
            <p className="text-sm text-slate-600">
              Configure each event as <code className="text-xs font-mono bg-slate-100 px-1 rounded">SSO_ONLY</code>,{' '}
              <code className="text-xs font-mono bg-slate-100 px-1 rounded">EMAIL_ONLY</code>, or{' '}
              <code className="text-xs font-mono bg-slate-100 px-1 rounded">BOTH</code>.
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-2.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Database className="w-5 h-5" />
            </div>
            <h3 className="font-display font-bold text-slate-900">Google Sheets Database</h3>
            <p className="text-sm text-slate-600">
              Auto-initialized <code className="text-xs font-mono bg-slate-100 px-1 rounded">Admins</code>,{' '}
              <code className="text-xs font-mono bg-slate-100 px-1 rounded">Events</code>, and{' '}
              <code className="text-xs font-mono bg-slate-100 px-1 rounded">RSVPs</code> tabs with duplicate-safe upserts.
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-2.5">
            <div className="w-10 h-10 rounded-xl bg-cyan-50 text-cyan-600 flex items-center justify-center">
              <CalendarCheck2 className="w-5 h-5" />
            </div>
            <h3 className="font-display font-bold text-slate-900">Zero-Secret Deployment</h3>
            <p className="text-sm text-slate-600">
              Static React SPA on GitHub Pages with secrets injected at build time via GitHub Actions.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
