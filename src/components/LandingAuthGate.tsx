import { ShieldCheck, PlayCircle, BarChart3, Trophy } from 'lucide-react';
import { TeamLogo } from './TeamLogo.tsx';
import { IPL_FRANCHISES } from '../shared/franchises.ts';

interface LandingAuthGateProps {
  onSignIn: () => void;
  signingIn: boolean;
  error: string | null;
}

export function LandingAuthGate({ onSignIn, signingIn, error }: LandingAuthGateProps) {
  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex flex-col">
      {/* Clean 3-zone top bar */}
      <header className="w-full border-b border-slate-800/80 bg-[#0B0F17]/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <span className="font-display text-2xl font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            CreaseHQ
          </span>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            <a href="#features" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Engine
            </a>
            <a href="#franchises" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Franchises
            </a>
            <a href="#analytics" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Analytics
            </a>
          </nav>
          <button
            onClick={onSignIn}
            disabled={signingIn}
            className="px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {signingIn ? 'Signing in...' : 'Sign in with Google'}
          </button>
        </div>
      </header>

      {/* Hero split using generated stadium image */}
      <main className="flex-1">
        <section className="relative overflow-hidden border-b border-slate-800">
          <div className="absolute inset-0 bg-gradient-to-br from-[#0B1120] via-[#0B0F17] to-[#062118]">
            <img
              src="/src/assets/images/hero_stadium_night_1797940793224.jpg"
              alt="Floodlit Indian T20 cricket stadium at night"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover opacity-35"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F17] via-[#0B0F17]/70 to-[#0B0F17]/50" />
          </div>

          <div className="relative max-w-7xl mx-auto px-6 py-20 lg:py-28 grid lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <p className="text-xs font-medium tracking-wider text-emerald-400">
                Indian Premier League · Ball-by-Ball Simulation &amp; Tournament Platform
              </p>
              <h1
                className="font-display text-5xl sm:text-6xl lg:text-7xl font-bold leading-[0.98] tracking-tight text-white"
                style={{ textWrap: 'balance' }}
              >
                Command Every Over, Squad &amp; Championship Season
              </h1>
              <p className="text-base sm:text-lg text-slate-300 max-w-2xl leading-relaxed">
                Manage all 10 IPL franchises, configure Playing XIs with Impact Player rules, direct live batting and bowling strategy after every over, and preserve every ball, scorecard, and season record in PostgreSQL.
              </p>

              {error && (
                <div className="p-3 rounded-lg bg-red-500/15 border border-red-500/30 text-sm text-red-200 max-w-xl">
                  {error}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  onClick={onSignIn}
                  disabled={signingIn}
                  className="px-6 py-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition-colors inline-flex items-center gap-2 cursor-pointer"
                >
                  <PlayCircle className="w-4 h-4" />
                  {signingIn ? 'Connecting workspace...' : 'Launch IPL Workspace'}
                </button>
                <span className="text-xs text-slate-400">
                  10 franchises · 70 league fixtures · Playoffs &amp; Super Over rules
                </span>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-xl overflow-hidden border border-slate-700/70 bg-slate-900/75 backdrop-blur-sm">
                <div className="relative h-64 bg-gradient-to-br from-slate-900 to-emerald-950">
                  <img
                    src="/src/assets/images/trophy_stage_dark_1797940793072.jpg"
                    alt="T20 Championship Trophy"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-transparent" />
                  <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between">
                    <div>
                      <p className="text-xs text-emerald-300 font-medium">Full Tournament Engine</p>
                      <p className="font-display text-2xl font-bold text-white">Qualifier 1 · Eliminator · Final</p>
                    </div>
                  </div>
                </div>
                <div className="p-5 grid grid-cols-3 gap-4 border-t border-slate-800 text-center">
                  <div>
                    <p className="font-mono text-2xl font-semibold text-white tabular-nums">10</p>
                    <p className="text-xs text-slate-400">Franchises</p>
                  </div>
                  <div>
                    <p className="font-mono text-2xl font-semibold text-white tabular-nums">70</p>
                    <p className="text-xs text-slate-400">League Games</p>
                  </div>
                  <div>
                    <p className="font-mono text-2xl font-semibold text-white tabular-nums">20</p>
                    <p className="text-xs text-slate-400">SQL Tables</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Feature highlights */}
        <section id="features" className="max-w-7xl mx-auto px-6 py-16 grid md:grid-cols-3 gap-8">
          <div className="space-y-3 border-t border-slate-800 pt-5">
            <PlayCircle className="w-5 h-5 text-emerald-400" />
            <h2 className="font-display text-2xl font-bold text-white">Deterministic Ball-by-Ball Engine</h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              Seeded, neutral T20 simulation driven by 23 player attributes, pitch wear, weather, dew, boundary size, fatigue, and over-by-over captaincy strategy.
            </p>
          </div>
          <div className="space-y-3 border-t border-slate-800 pt-5" id="analytics">
            <BarChart3 className="w-5 h-5 text-emerald-400" />
            <h2 className="font-display text-2xl font-bold text-white">Reconciled Stats &amp; Official NRR</h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              Transactional updates across live scorecards, fall of wickets, partnerships, Orange &amp; Purple Cap rankings, team analytics charts, and multi-season points tables.
            </p>
          </div>
          <div className="space-y-3 border-t border-slate-800 pt-5">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <h2 className="font-display text-2xl font-bold text-white">Live Field &amp; Captaincy Controls</h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              Enforces 4-over bowler quotas, Powerplay and death-over rules, Impact Player substitutions, and interactive drag-and-drop field placement.
            </p>
          </div>
        </section>

        {/* 10 Franchises band */}
        <section id="franchises" className="border-t border-slate-800 bg-slate-950/60">
          <div className="max-w-7xl mx-auto px-6 py-14">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
              <div>
                <p className="text-xs text-emerald-400 font-medium mb-1">All 10 Official Franchises</p>
                <h2 className="font-display text-3xl font-bold text-white">Ready for Season Simulation &amp; Custom CSV Rosters</h2>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Trophy className="w-4 h-4 text-amber-400" />
                <span>Editable squads, coaches, captains &amp; venues</span>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
              {IPL_FRANCHISES.map((f) => (
                <div
                  key={f.shortCode}
                  className="p-4 rounded-xl border border-slate-800 bg-slate-900/60 flex items-center gap-3"
                >
                  <TeamLogo shortCode={f.shortCode} primaryColor={f.primaryColor} secondaryColor={f.secondaryColor} size="md" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{f.shortCode}</p>
                    <p className="text-xs text-slate-400 truncate">{f.city}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800 py-6 px-6 text-center text-xs text-slate-500">
        CreaseHQ · Indian Premier League Simulation &amp; Tournament Management Platform
      </footer>
    </div>
  );
}
