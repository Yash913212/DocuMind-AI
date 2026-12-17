'use client';

import { useId, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BrainCircuit,
  FileUp,
  Layers,
  MessageSquareText,
  Network,
  ScanText,
  Sparkles,
  X,
} from 'lucide-react';
import './cinematic-journey-map.css';

export type WorkspaceViewId = 'home' | 'library' | 'architecture' | 'chat' | 'map' | 'compare' | 'study';

export type JourneyStage = {
  id: number;
  code: string;
  title: string;
  shortTitle: string;
  subtitle: string;
  detail: string;
  viewId: Exclude<WorkspaceViewId, 'home'>;
  toolLabel: string;
  accent: 'cyan' | 'blue' | 'purple' | 'emerald';
  focal?: boolean;
  icon: typeof FileUp;
};

export const JOURNEY_STAGES: JourneyStage[] = [
  {
    id: 1,
    code: '01',
    title: 'Document Upload',
    shortTitle: 'Upload',
    subtitle: 'Floating PDFs & engineering files',
    detail: 'Ingest technical manuals, spreadsheets, presentations, and drawings with collection-aware privacy routing.',
    viewId: 'library',
    toolLabel: 'Document library',
    accent: 'cyan',
    icon: FileUp,
  },
  {
    id: 2,
    code: '02',
    title: 'Content Extraction',
    shortTitle: 'Extract',
    subtitle: 'Layout, tables & diagram particles',
    detail: 'Preserve document hierarchy, structured Markdown tables, page anchors, and multimodal figure captions.',
    viewId: 'architecture',
    toolLabel: 'System architecture',
    accent: 'blue',
    icon: ScanText,
  },
  {
    id: 3,
    code: '03',
    title: 'AI Processing',
    shortTitle: 'AI Core',
    subtitle: 'Central neural & hybrid retrieval brain',
    detail: 'Fuse dense vector search, BM25 lexical matching, and cross-encoder reranking around grounded evidence.',
    viewId: 'chat',
    toolLabel: 'Chat & reasoning',
    accent: 'purple',
    focal: true,
    icon: BrainCircuit,
  },
  {
    id: 4,
    code: '04',
    title: 'Knowledge Understanding',
    shortTitle: 'Knowledge',
    subtitle: 'Semantic nodes & relationship map',
    detail: 'Connect components, specifications, and safety procedures across your library in an interactive knowledge atlas.',
    viewId: 'map',
    toolLabel: 'Knowledge map',
    accent: 'purple',
    icon: Network,
  },
  {
    id: 5,
    code: '05',
    title: 'Intelligent Interaction',
    shortTitle: 'Compare',
    subtitle: 'Revision deltas & citation checks',
    detail: 'Inspect altered parameters, tolerances, and safety warnings across revisions side by side with source proof.',
    viewId: 'compare',
    toolLabel: 'Revision comparison',
    accent: 'cyan',
    icon: MessageSquareText,
  },
  {
    id: 6,
    code: '06',
    title: 'Smart Insights',
    shortTitle: 'Insights',
    subtitle: 'Active recall & study synthesis',
    detail: 'Transform indexed manuals into context-grounded study decks, flashcards, and actionable engineering insights.',
    viewId: 'study',
    toolLabel: 'Generate questions',
    accent: 'emerald',
    icon: Sparkles,
  },
];

export function CinematicJourneyMap({
  activeView = 'home',
  onNavigate,
  paused = false,
  variant = 'embedded',
  onClose,
}: {
  activeView?: string;
  onNavigate: (viewId: string) => void;
  paused?: boolean;
  variant?: 'embedded' | 'modal';
  onClose?: () => void;
}) {
  const headingId = useId();
  const matchedStage = JOURNEY_STAGES.find(s => s.viewId === activeView)?.id ?? 3;
  const [selectedStage, setSelectedStage] = useState<number>(matchedStage);
  const [viewMode, setViewMode] = useState<'interactive' | 'infographic'>('interactive');

  const activeStage = JOURNEY_STAGES.find(s => s.id === selectedStage) ?? JOURNEY_STAGES[2];
  const progressRatio = Math.max(0, Math.min(1, (activeStage.id - 1) / (JOURNEY_STAGES.length - 1)));
  const nextStage = JOURNEY_STAGES[activeStage.id] ?? JOURNEY_STAGES[0];

  return (
    <section
      className={`cjm-showcase ${variant === 'modal' ? 'cjm-showcase-modal' : 'cjm-showcase-embedded'} ${paused ? 'cjm-paused' : ''}`}
      id={variant === 'embedded' ? 'workspace-journey-map' : undefined}
      aria-labelledby={headingId}
    >
      <div className="cjm-ambient" aria-hidden="true" />
      <div className="cjm-inner">
        {variant === 'modal' && onClose && (
          <div className="cjm-modal-bar">
            <span className="cjm-modal-tag">WORKSPACE JOURNEY CONNECTOR</span>
            <button type="button" className="cjm-modal-close" onClick={onClose} aria-label="Close AI journey map">
              <X size={18} />
            </button>
          </div>
        )}

        <header className="cjm-header">
          <div className="cjm-kicker">
            <span className="cjm-pulse" aria-hidden="true" />
            <span>CINEMATIC INTELLIGENCE ECOSYSTEM · 01 → 06</span>
          </div>
          <h2 id={headingId} className="cjm-title">
            DocuMind AI
          </h2>
          <p className="cjm-subtitle">From Documents to Intelligence.</p>

          <div className="cjm-mode-switch" role="group" aria-label="Journey map view mode">
            <button
              type="button"
              aria-pressed={viewMode === 'interactive'}
              onClick={() => setViewMode('interactive')}
            >
              <Layers size={14} />
              Interactive 6-Stage Map
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'infographic'}
              onClick={() => setViewMode('infographic')}
            >
              <Sparkles size={14} />
              4K 21:9 Infographic
            </button>
          </div>
        </header>

        {viewMode === 'interactive' ? (
          <div className="cjm-stage-deck">
            <div className="cjm-pathway" aria-hidden="true">
              <div className="cjm-pathway-track" />
              <div
                className="cjm-pathway-active"
                style={{ transform: `scaleX(${progressRatio})` }}
              />
              <span className="cjm-particle cjm-particle-1" />
              <span className="cjm-particle cjm-particle-2" />
              <span className="cjm-particle cjm-particle-3" />
            </div>

            <ol className="cjm-stations" aria-label="DocuMind AI horizontal journey stations">
              {JOURNEY_STAGES.map(stage => {
                const Icon = stage.icon;
                const isActive = stage.id === activeStage.id;
                const isReached = stage.id <= activeStage.id;
                const isCurrentView = stage.viewId === activeView;
                return (
                  <li key={stage.id} className="cjm-station-item">
                    <button
                      type="button"
                      className={`cjm-station cjm-accent-${stage.accent} ${stage.focal ? 'is-focal' : ''} ${isActive ? 'is-active' : ''} ${isReached ? 'is-reached' : ''}`}
                      onClick={() => setSelectedStage(stage.id)}
                      onDoubleClick={() => onNavigate(stage.viewId)}
                      aria-current={isActive ? 'step' : undefined}
                    >
                      <span className="cjm-platform">
                        <span className="cjm-platform-glow" aria-hidden="true" />
                        <span className="cjm-platform-core">
                          <Icon size={stage.focal ? 26 : 21} strokeWidth={1.6} />
                        </span>
                      </span>
                      <span className="cjm-station-code">
                        {stage.code}{isCurrentView ? ' · HERE' : ''}
                      </span>
                      <span className="cjm-station-title">{stage.title}</span>
                      <span className="cjm-station-sub">{stage.subtitle}</span>
                      <span className="cjm-station-jump">
                        {stage.toolLabel} <ArrowUpRight size={12} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>

            <div className="cjm-inspector" aria-live="polite">
              <div className="cjm-inspector-meta">
                <span>STAGE {activeStage.code} / 06 · {activeStage.toolLabel.toUpperCase()}</span>
                <strong>{activeStage.title}</strong>
              </div>
              <p>{activeStage.detail}</p>
              <div className="cjm-inspector-actions">
                <button
                  type="button"
                  className="cjm-inspector-step"
                  onClick={() => setSelectedStage(nextStage.id)}
                >
                  Next: {nextStage.code} <ArrowRight size={13} />
                </button>
                <button
                  type="button"
                  className="cjm-inspector-cta"
                  onClick={() => onNavigate(activeStage.viewId)}
                >
                  Open {activeStage.toolLabel} <ArrowUpRight size={14} />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <figure className="cjm-infographic-frame">
            <img
              src="/assets/cinematic/documind-ai-journey-map.png"
              alt="DocuMind AI horizontal AI journey map infographic showing 01 Document Upload, 02 Content Extraction, 03 AI Processing, 04 Knowledge Understanding, 05 Intelligent Interaction, and 06 Smart Insights connected by a continuous glowing pathway."
              width={4032}
              height={1728}
            />
            <figcaption className="cjm-infographic-caption">
              <span>21:9 ULTRA-WIDE ARCHITECTURE MAP · 4K EDITION</span>
              <a
                href="/assets/cinematic/documind-ai-journey-map.png"
                target="_blank"
                rel="noopener noreferrer"
              >
                Open full 4K image <ArrowUpRight size={13} />
              </a>
            </figcaption>
          </figure>
        )}
      </div>
    </section>
  );
}
