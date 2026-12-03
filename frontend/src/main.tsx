import { createRoot } from 'react-dom/client';
import { App } from './App';
import { installGlobalErrorHandlers } from './lib/logger';
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/inter';
import './styles.css';

installGlobalErrorHandlers();

// No <StrictMode>: its double effect run would start the Babylon engine and the
// intro cinematic twice in development.
createRoot(document.getElementById('root') as HTMLElement).render(<App />);
