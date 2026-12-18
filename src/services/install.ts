/** Rilevamento dell'installazione sulla schermata Home. */

interface NavigatorWithStandalone extends Navigator {
  /** Proprietà non standard di Safari iOS: true quando l'app è aperta dall'icona. */
  standalone?: boolean;
}

export function isStandalone(win: Window = window): boolean {
  const nav = win.navigator as NavigatorWithStandalone;
  return win.matchMedia('(display-mode: standalone)').matches || nav.standalone === true;
}

/** iPhone, iPod o iPad (che da iPadOS 13 si presenta come Mac con schermo touch). */
export function isAppleMobile(nav: Navigator = navigator): boolean {
  const ua = nav.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && nav.maxTouchPoints > 1);
}
