// Shown instead of the app in a browser tab on an iPhone.

import { Letters } from '../components/Lettering.tsx';

const ShareIcon = () => (
  <svg className="icon" viewBox="0 0 24 24" role="img" aria-label="Share icon">
    <path d="M12 15V3M8 6.5 12 2.5l4 4M7 10H5v11h14V10h-2" />
  </svg>
);

export function InstallScreen() {
  return (
    <div className="page">
      <img className="logo" src={`${import.meta.env.BASE_URL}pwa-192x192.png`} alt="" />
      <h1><Letters text="Darts" size={6} /></h1>
      <p>Put the app on your home screen and open it from there. It then works offline and keeps your matches.</p>
      <ol className="steps">
        <li><span>Tap <b>Share</b> <ShareIcon /> in Safari. If you don't see it, tap <b>•••</b> first.</span></li>
        <li><span>Choose <b>Add to Home Screen</b>. You may have to scroll down.</span></li>
        <li><span>If there is a switch called <b>Open as Web App</b>, leave it on. Tap <b>Add</b>.</span></li>
        <li><span>Open <b>Darts</b> from your home screen.</span></li>
      </ol>
      <p className="dim">Nothing is saved in this tab.</p>
    </div>
  );
}
