import { BrowserWindow, net, protocol } from 'electron';
import { randomUUID } from 'node:crypto';
import { join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const INTERFACE = join(__dirname, 'interface', 'browser');
const ACCUEIL = 'app://interface/index.html';

/** Pages servies le temps d'une conversion en PDF ; rien n'est écrit sur le disque. */
const pagesTemporaires = new Map<string, string>();

/** À appeler avant que l'application soit prête. */
export function declarerProtocole(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: 'app', privileges: { standard: true, secure: true } },
  ]);
}

export function servirInterface(): void {
  protocol.handle('app', (requete) => {
    const url = new URL(requete.url);
    if (url.host === 'document') {
      const html = pagesTemporaires.get(url.pathname.slice(1));

      return new Response(html ?? '', {
        status: html ? 200 : 404,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    }
    const fichier = resolve(join(INTERFACE, decodeURIComponent(url.pathname)));
    if (!fichier.startsWith(INTERFACE + sep)) return new Response('', { status: 404 });

    return net.fetch(pathToFileURL(fichier).href);
  });
}

export async function versPdf(html: string): Promise<Uint8Array> {
  const id = randomUUID();
  pagesTemporaires.set(id, html);
  const f = new BrowserWindow({
    show: false,
    webPreferences: { sandbox: true, javascript: false },
  });
  try {
    await f.loadURL(`app://document/${id}`);

    return await f.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true });
  } finally {
    pagesTemporaires.delete(id);
    f.destroy();
  }
}

export function creerFenetre(surFermeture: () => void): BrowserWindow {
  const fenetre = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    title: 'Relevé Arbitrage 75',
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  fenetre.setMenuBarVisibility(false);
  fenetre.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  fenetre.webContents.on('will-navigate', (e) => e.preventDefault());
  fenetre.on('closed', surFermeture);
  void fenetre.loadURL(ACCUEIL);

  return fenetre;
}
