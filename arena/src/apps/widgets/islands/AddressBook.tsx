import { useState } from 'react';
import { addresses, ADDRESS_MESSAGE, type Address } from '../addresses';
import { Status, ready } from './ui';

const CLOSE_DELAY_MS = 800;

/** Runs inside the popup: sends the chosen address to the page that opened it, then closes. */
function AddressBook() {
  const [status, setStatus] = useState('');

  function choose(address: Address) {
    if (!window.opener) {
      setStatus('Open this page from the checkout to send an address back.');
      return;
    }
    window.opener.postMessage({ type: ADDRESS_MESSAGE, address }, window.location.origin);
    setStatus(`Sent the ${address.label} address to the checkout. This window closes in a moment.`);
    setTimeout(() => window.close(), CLOSE_DELAY_MS);
  }

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-3" aria-label="Saved addresses">
        {addresses.map((a) => (
          <li key={a.label} className="app-card flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-semibold">{a.label}</p>
              <p className="text-sm text-app-muted">{a.lines.join(', ')}</p>
            </div>
            <button type="button" className="app-btn" onClick={() => choose(a)}>
              Use {a.label} address
            </button>
          </li>
        ))}
      </ul>
      <Status>{status}</Status>
    </div>
  );
}

export default ready(AddressBook);
