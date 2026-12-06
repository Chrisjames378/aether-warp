import { FormEvent, useState } from 'react';
import {
  ArxivPaperItem,
  NasaExoplanetSearchItem,
  StarSystem,
} from '../shared/warpTypes';
import { BookOpen, Check, Globe, Search, Sparkles, X } from 'lucide-react';

interface ScienceBrowserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStarSelected: (star: StarSystem) => void;
  onPaperPinned: (snapshotState: Record<string, unknown>) => void;
  onToast: (
    title: string,
    subtitle: string,
    tone: 'cyan' | 'emerald' | 'amber' | 'rose',
  ) => void;
}

export function ScienceBrowserModal({
  isOpen,
  onClose,
  onStarSelected,
  onPaperPinned,
  onToast,
}: ScienceBrowserModalProps) {
  const [tab, setTab] = useState<'exoplanets' | 'arxiv'>('exoplanets');

  // NASA TAP Search
  const [planetQuery, setPlanetQuery] = useState('TOI-700');
  const [planetLoading, setPlanetLoading] = useState(false);
  const [planetError, setPlanetError] = useState<string | null>(null);
  const [planetResults, setPlanetResults] = useState<NasaExoplanetSearchItem[]>([]);
  const [lockingPlanet, setLockingPlanet] = useState<string | null>(null);

  // arXiv Search
  const [arxivQuery, setArxivQuery] = useState('alcubierre OR warp drive OR spacetime metric');
  const [arxivLoading, setArxivLoading] = useState(false);
  const [arxivError, setArxivError] = useState<string | null>(null);
  const [arxivResults, setArxivResults] = useState<ArxivPaperItem[]>([]);
  const [pinningId, setPinningId] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSearchExoplanets = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!planetQuery.trim() || planetLoading) return;
    setPlanetLoading(true);
    setPlanetError(null);
    try {
      const res = await fetch(
        `/api/science/exoplanets/search?q=${encodeURIComponent(planetQuery.trim())}`,
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `NASA TAP error (${res.status})`);
      }
      setPlanetResults(Array.isArray(data.planets) ? data.planets : []);
    } catch (err) {
      setPlanetError(err instanceof Error ? err.message : 'Exoplanet search failed.');
    } finally {
      setPlanetLoading(false);
    }
  };

  const handleLockPlanet = async (planet: NasaExoplanetSearchItem) => {
    if (!planet.sy_dist || lockingPlanet) return;
    setLockingPlanet(planet.pl_name);
    try {
      const res = await fetch('/api/mission/add-star', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(planet),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Failed to lock planet (${res.status})`);
      }
      if (data.star) {
        onStarSelected(data.star as StarSystem);
      }
      onToast(
        'Target Exoplanet Locked',
        `${planet.pl_name} (${(planet.sy_dist * 3.26156).toFixed(2)} ly) active in 3D solver.`,
        'emerald',
      );
      onClose();
    } catch (err) {
      onToast(
        'Target Lock Error',
        err instanceof Error ? err.message : 'Unable to lock target planet.',
        'rose',
      );
    } finally {
      setLockingPlanet(null);
    }
  };

  const handleSearchArxiv = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!arxivQuery.trim() || arxivLoading) return;
    setArxivLoading(true);
    setArxivError(null);
    try {
      const res = await fetch(
        `/api/science/papers?q=${encodeURIComponent(arxivQuery.trim())}`,
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `arXiv search error (${res.status})`);
      }
      setArxivResults(Array.isArray(data.papers) ? data.papers : []);
    } catch (err) {
      setArxivError(err instanceof Error ? err.message : 'arXiv search failed.');
    } finally {
      setArxivLoading(false);
    }
  };

  const handlePinPaper = async (paper: ArxivPaperItem) => {
    if (pinningId) return;
    setPinningId(paper.id);
    try {
      const res = await fetch('/api/science/pin-paper', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: paper.title,
          summary: paper.summary,
          url: paper.url,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Failed to pin paper (${res.status})`);
      }
      if (data.state) {
        onPaperPinned(data.state);
      }
      onToast('arXiv Paper Pinned', paper.title.slice(0, 72), 'emerald');
      onClose();
    } catch (err) {
      onToast(
        'Pin Error',
        err instanceof Error ? err.message : 'Unable to pin arXiv paper.',
        'rose',
      );
    } finally {
      setPinningId(null);
    }
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 overflow-y-auto">
      <div className="w-full max-w-4xl rounded-xl bg-[#070b17] border border-slate-800 shadow-2xl overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-slate-800 bg-[#0b1120] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-cyan-400 shrink-0" />
            <div>
              <h2 className="text-base font-display font-bold text-slate-100">
                Live NASA Exoplanet Archive &amp; arXiv Explorer
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Query real confirmed exoplanets via NASA TAP or pin live arXiv relativity preprints to your R&amp;D dossier
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close science explorer"
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-3 border-b border-slate-800 bg-[#070b17] flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('exoplanets')}
            className={`px-4 py-2 rounded-lg text-xs font-medium flex items-center gap-2 whitespace-nowrap transition-colors ${
              tab === 'exoplanets'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'bg-[#0b1120] text-slate-400 border border-slate-800 hover:text-slate-200'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>NASA Exoplanet TAP Search</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('arxiv')}
            className={`px-4 py-2 rounded-lg text-xs font-medium flex items-center gap-2 whitespace-nowrap transition-colors ${
              tab === 'arxiv'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                : 'bg-[#0b1120] text-slate-400 border border-slate-800 hover:text-slate-200'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>arXiv Physics Preprints</span>
          </button>
        </div>

        <div className="p-6 max-h-[75vh] overflow-y-auto space-y-4">
          {tab === 'exoplanets' && (
            <div className="space-y-4">
              <form onSubmit={handleSearchExoplanets} className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={planetQuery}
                  onChange={(e) => setPlanetQuery(e.target.value)}
                  placeholder="Search confirmed exoplanets (e.g. TOI-700, LHS 1140, Ross 128, Tau Ceti)..."
                  className="flex-1 min-w-[220px] rounded-lg bg-[#0b1120] border border-slate-700 px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  disabled={planetLoading}
                  className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>{planetLoading ? 'Querying TAP...' : 'Query NASA Archive'}</span>
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-400">
                <span>Quick lookups:</span>
                {['TOI-700', 'LHS 1140', 'Ross 128', 'Teegarden', 'Gliese 667'].map(
                  (sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => setPlanetQuery(sample)}
                      className="text-cyan-400 hover:text-cyan-300 underline-offset-2 hover:underline"
                    >
                      {sample}
                    </button>
                  ),
                )}
              </div>

              {planetError && (
                <div className="p-3 rounded-lg bg-rose-950/40 border border-rose-500/40 text-xs font-mono text-rose-200">
                  {planetError}
                </div>
              )}

              {planetResults.length === 0 && !planetLoading && !planetError && (
                <div className="p-6 rounded-xl bg-[#0b1120] border border-slate-800 text-center text-xs font-mono text-slate-400">
                  Run a search above to inspect live confirmed exoplanet parameters from Caltech / NASA Exoplanet Archive TAP.
                </div>
              )}

              <div className="space-y-2">
                {planetResults.map((p) => {
                  const ly = p.sy_dist ? (p.sy_dist * 3.26156).toFixed(2) : null;
                  return (
                    <div
                      key={p.pl_name}
                      className="p-3.5 rounded-xl bg-[#0b1120] border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="text-sm font-semibold text-slate-100">
                          {p.pl_name}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                          {ly ? `${ly} ly (${p.sy_dist?.toFixed(2)} pc)` : 'Distance N/A'}
                          <span className="mx-2 text-slate-600">·</span>
                          <span>Radius: {p.pl_rade ? `${p.pl_rade.toFixed(2)} R⊕` : 'N/A'}</span>
                          <span className="mx-2 text-slate-600">·</span>
                          <span>T_eq: {p.pl_eqt ? `${Math.round(p.pl_eqt)} K` : 'N/A'}</span>
                          {p.st_spectype ? (
                            <>
                              <span className="mx-2 text-slate-600">·</span>
                              <span>{p.st_spectype}</span>
                            </>
                          ) : null}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!p.sy_dist || lockingPlanet === p.pl_name}
                        onClick={() => void handleLockPlanet(p)}
                        className="px-3.5 py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>
                          {lockingPlanet === p.pl_name ? 'Locking...' : 'Lock as Target'}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'arxiv' && (
            <div className="space-y-4">
              <form onSubmit={handleSearchArxiv} className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={arxivQuery}
                  onChange={(e) => setArxivQuery(e.target.value)}
                  placeholder="Search arXiv (e.g. alcubierre, Lentz soliton, Casimir negative energy)..."
                  className="flex-1 min-w-[220px] rounded-lg bg-[#0b1120] border border-slate-700 px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  disabled={arxivLoading}
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>{arxivLoading ? 'Searching arXiv...' : 'Search arXiv'}</span>
                </button>
              </form>

              {arxivError && (
                <div className="p-3 rounded-lg bg-rose-950/40 border border-rose-500/40 text-xs font-mono text-rose-200">
                  {arxivError}
                </div>
              )}

              {arxivResults.length === 0 && !arxivLoading && !arxivError && (
                <div className="p-6 rounded-xl bg-[#0b1120] border border-slate-800 text-center text-xs font-mono text-slate-400">
                  Search live arXiv preprints to browse papers and ground your AI verification cycles.
                </div>
              )}

              <div className="space-y-2.5">
                {arxivResults.map((paper) => (
                  <div
                    key={paper.id}
                    className="p-4 rounded-xl bg-[#0b1120] border border-slate-800 space-y-2"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-100 leading-snug">
                          {paper.title}
                        </h3>
                        <div className="text-[11px] font-mono text-slate-400 mt-1">
                          {paper.published ? `Submitted ${paper.published} · ` : ''}
                          {paper.url}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={pinningId === paper.id}
                        onClick={() => void handlePinPaper(paper)}
                        className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 text-xs font-medium whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        {pinningId === paper.id ? 'Pinning...' : 'Pin to Dossier'}
                      </button>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">{paper.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
