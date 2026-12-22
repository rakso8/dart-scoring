/** iPhone or iPad. An iPad says it is a Mac, but has a touch screen. */
function isIOS(): boolean {
  const { userAgent, maxTouchPoints } = navigator;
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}

function isInstalled(): boolean {
  return (navigator as { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches;
}

/**
 * On an iPhone, a browser tab and the installed app don't share data, so the
 * tab only explains how to install. `?show=install` shows that screen anywhere.
 */
export function mustInstallFirst(): boolean {
  return new URLSearchParams(location.search).get('show') === 'install' || (isIOS() && !isInstalled());
}
