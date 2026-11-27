import { Navigate, Route, Routes } from 'react-router-dom';

import { AppShell } from '@x10/shared/runtime';

import { AboutPage } from './pages/AboutPage';
import { BoardPage } from './pages/BoardPage';
import { CapacityCardPage } from './pages/CapacityCardPage';
import { ClickerPage } from './pages/ClickerPage';
import { DrillPage } from './pages/DrillPage';
import { HomePage } from './pages/HomePage';
import { WalkExitsPage } from './pages/WalkExitsPage';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<AppShell immersive><HomePage /></AppShell>} />
      <Route path="/clicker" element={<AppShell><ClickerPage /></AppShell>} />
      <Route path="/drill" element={<AppShell><DrillPage /></AppShell>} />
      <Route path="/walk" element={<AppShell><WalkExitsPage /></AppShell>} />
      <Route path="/board" element={<AppShell wide><BoardPage /></AppShell>} />
      <Route path="/card" element={<AppShell><CapacityCardPage /></AppShell>} />
      <Route path="/about" element={<AppShell><AboutPage /></AppShell>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
