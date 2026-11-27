import {
  ClipboardCheck,
  Compass,
  FileBadge2,
  Hand,
  Info,
  Monitor,
  Timer,
} from 'lucide-react';

import { mountApp } from '@x10/shared/runtime';

import { App } from './App';
import { config } from './app.config';
import './index.css';

const icons: Record<string, React.ReactNode> = {
  '/': <Compass />,
  '/clicker': <Hand />,
  '/drill': <Timer />,
  '/walk': <ClipboardCheck />,
  '/board': <Monitor />,
  '/card': <FileBadge2 />,
  '/about': <Info />,
};

const nav = config.nav.map((item) => ({
  ...item,
  icon: icons[item.to],
}));

mountApp({ ...config, nav }, <App />);
