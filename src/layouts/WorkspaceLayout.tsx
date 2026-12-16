import type { ReactNode } from 'react';

interface WorkspaceLayoutProps {
  topBar: ReactNode;
  children: ReactNode;
}

export function WorkspaceLayout({ topBar, children }: WorkspaceLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-100 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-[#0F1B38] text-white">
        {topBar}
      </header>
      <main className="flex-1">{children}</main>
    </div>
  );
}
