import { createRoot } from 'react-dom/client';
import { loadScreens } from '../core/part.mjs';
import { createSession } from '../core/session.mjs';
import { PARTS } from '../parts/index.mjs';
import { App } from '../ui/app.jsx';
import { platform } from './platform.jsx';
import { followWindow } from './window.mjs';

const session = createSession({ ask: platform.ask, listen: platform.listen, parts: PARTS });
followWindow(session);
const screens = await loadScreens(PARTS);
createRoot(document.getElementById('root')).render(<App session={session} platform={platform} parts={PARTS} screens={screens} />);
session.start();
