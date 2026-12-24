import { createRoot } from 'react-dom/client';
import { createSession } from '../core/session.mjs';
import { App } from '../ui/app.jsx';
import { platform } from './platform.jsx';
import { followWindow } from './window.mjs';

followWindow();
const session = createSession(platform.ask);
createRoot(document.getElementById('root')).render(<App session={session} platform={platform} />);
session.start();
