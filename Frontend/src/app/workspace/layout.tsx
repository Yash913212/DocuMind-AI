import type { Metadata } from 'next';
import WorkspaceHost from '../../components/WorkspaceHost';
import '../../index.css';
import '../../App.css';
import '../../styles/workspace.css';
export const metadata: Metadata = { title: 'Workspace | DocuMind AI', robots: { index: false, follow: false } };
export default function WorkspaceLayout({ children }: { children: React.ReactNode }) { return <WorkspaceHost>{children}</WorkspaceHost>; }
