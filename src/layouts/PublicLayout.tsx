import type { ReactNode } from 'react';
import { Footer } from '../components/common/Footer';
import { Navbar } from '../components/common/Navbar';

export function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <Navbar />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}
