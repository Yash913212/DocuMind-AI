import { useId } from 'react';
import { ArrowUpRight, Download } from 'lucide-react';
import guide from '../data/projectGuide.json';
import '../styles/project-guide.css';

export function ProjectGuideCard() {
  const titleId = useId();
  return <section className="project-guide-card" aria-labelledby={titleId}>
    <img className="project-guide-cover" src={guide.cover} alt="Cover of the DocuMind AI project guide" width={88} height={125} loading="lazy" />
    <div className="project-guide-copy">
      <span className="project-guide-eyebrow">THE PROJECT, DOCUMENTED</span>
      <h2 id={titleId}>The whole project, in one guide.</h2>
      <p>Explore every feature, the architecture, privacy controls, setup and troubleshooting.</p>
      <span className="project-guide-meta">PDF · {guide.pages} pages · {guide.size} <span>Updated {guide.edition}</span></span>
    </div>
    <div className="project-guide-actions">
      <a href={guide.href} download="DocuMind-AI-Project-Guide.pdf" className="project-guide-download"><Download size={16} />Download PDF</a>
      <a href={guide.href} target="_blank" rel="noopener noreferrer" className="project-guide-read">Read guide <ArrowUpRight size={15} /><span className="sr-only"> (opens in a new tab)</span></a>
    </div>
  </section>;
}
