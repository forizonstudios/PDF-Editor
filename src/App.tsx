import { useEffect, useState } from 'react';
import {
  Combine,
  Scissors,
  LayoutGrid,
  RotateCw,
  Images,
  FileImage,
  Stamp,
  Hash,
  Minimize2,
  ShieldCheck,
  Sun,
  Moon,
  Search,
  FileText,
} from 'lucide-react';
import { TOOLS } from './data/tools';
import type { ToolId } from './types';
import { ToolWorkspace } from './components/ToolWorkspace';
import { PrivacyDialog } from './components/PrivacyDialog';

const TOOL_ICONS: Record<ToolId, typeof Combine> = {
  merge: Combine,
  split: Scissors,
  organize: LayoutGrid,
  rotate: RotateCw,
  'pdf-to-images': Images,
  'images-to-pdf': FileImage,
  watermark: Stamp,
  'page-numbers': Hash,
  compress: Minimize2,
};

function getSystemScheme(): 'light' | 'dark' {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function App() {
  const [activeToolId, setActiveToolId] = useState<ToolId | null>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | 'organize' | 'convert' | 'edit' | 'optimize'>(
    'all'
  );
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [filesProcessed, setFilesProcessed] = useState(0);
  const [storedScheme, setStoredScheme] = useState<string | null>(() => {
    try {
      return localStorage.getItem('color-scheme');
    } catch {
      return null;
    }
  });

  // Sync color-scheme across tabs
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'color-scheme') {
        setStoredScheme(e.newValue);
        const meta = document.querySelector('meta[name="color-scheme"]');
        if (meta) meta.setAttribute('content', e.newValue ?? 'light dark');
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const toggleTheme = () => {
    const system = getSystemScheme();
    const current = (storedScheme as 'light' | 'dark' | null) ?? system;
    const target = current === 'dark' ? 'light' : 'dark';
    const nextStored = target === system ? null : target;

    try {
      if (nextStored) {
        localStorage.setItem('color-scheme', nextStored);
      } else {
        localStorage.removeItem('color-scheme');
      }
    } catch {
      // ignore storage errors
    }

    setStoredScheme(nextStored);
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.setAttribute('content', nextStored ?? 'light dark');
  };

  const activeTool = TOOLS.find((t) => t.id === activeToolId) ?? null;

  const filteredTools = TOOLS.filter((t) => {
    const matchesCat = category === 'all' || t.category === category;
    const q = query.trim().toLowerCase();
    const matchesQuery =
      !q || t.name.toLowerCase().includes(q) || t.shortDesc.toLowerCase().includes(q);
    return matchesCat && matchesQuery;
  });

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="header-inner">
          <button
            type="button"
            className="brand"
            onClick={() => setActiveToolId(null)}
          >
            <span className="brand-mark">
              <FileText size={18} />
            </span>
            <span className="brand-name">PDF Editor</span>
          </button>

          <div className="header-actions">
            <button
              type="button"
              className="privacy-pill"
              onClick={() => setPrivacyOpen(true)}
            >
              <ShieldCheck size={15} />
              <span>100% Private • 0 B Uploaded</span>
            </button>

            <button
              type="button"
              className="icon-btn theme-toggle"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
            >
              <span className="theme-icon-dark">
                <Sun size={17} />
              </span>
              <span className="theme-icon-light">
                <Moon size={17} />
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="main-content">
        {activeTool ? (
          <ToolWorkspace
            tool={activeTool}
            onBack={() => setActiveToolId(null)}
            onProcessed={(count) => setFilesProcessed((n) => n + count)}
          />
        ) : (
          <>
            <section className="hero">
              <div className="hero-badge">Zero servers • Zero limits • Instant local engine</div>
              <h1>Every PDF tool you need, 100% private.</h1>
              <p>
                Merge, split, organize, convert, watermark, and optimize PDFs right in your browser.
                Your files never leave your computer.
              </p>

              <div className="hero-controls">
                <div className="search-box">
                  <Search size={16} />
                  <input
                    type="search"
                    placeholder="Search tools (merge, split, images, watermark…)"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    aria-label="Search PDF tools"
                  />
                </div>

                <div className="filter-tabs" role="tablist" aria-label="Tool categories">
                  {(['all', 'organize', 'convert', 'edit', 'optimize'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      role="tab"
                      aria-selected={category === cat}
                      className={`filter-tab ${category === cat ? 'active' : ''}`}
                      onClick={() => setCategory(cat)}
                    >
                      {cat.charAt(0).toUpperCase() + cat.slice(1)}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            <section className="tool-grid" aria-label="PDF Tools">
              {filteredTools.map((tool) => {
                const Icon = TOOL_ICONS[tool.id];
                return (
                  <button
                    key={tool.id}
                    type="button"
                    className="tool-card"
                    onClick={() => setActiveToolId(tool.id)}
                  >
                    <span
                      className="tool-icon"
                      style={{
                        background: `color-mix(in srgb, ${tool.accent} 14%, transparent)`,
                        color: tool.accent,
                      }}
                    >
                      <Icon size={22} />
                    </span>
                    <h2>{tool.name}</h2>
                    <p>{tool.shortDesc}</p>
                  </button>
                );
              })}
            </section>
          </>
        )}
      </main>

      <footer className="site-footer">
        <p>PDF Editor — Open-source, client-side PDF toolkit. Everything runs locally.</p>
      </footer>

      <PrivacyDialog
        open={privacyOpen}
        onClose={() => setPrivacyOpen(false)}
        filesProcessed={filesProcessed}
      />
    </div>
  );
}
