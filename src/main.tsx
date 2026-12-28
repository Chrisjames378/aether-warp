import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { WorkspaceAuthGate } from './components/WorkspaceAuthGate';
import './index.css';

const application = import.meta.env.VITE_WORKSPACE_AUTH_ENABLED === 'true'
  ? <WorkspaceAuthGate><App /></WorkspaceAuthGate>
  : <App />;

createRoot(document.getElementById('root')!).render(application);
