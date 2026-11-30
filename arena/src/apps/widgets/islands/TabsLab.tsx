import { useEffect, useState } from 'react';
import { Panel, Status, ready } from './ui';
import { ADDRESS_MESSAGE, type Address } from '../addresses';

const INVOICE = 'INV-2026-0042';
const INVOICE_DELAY_MS = 1500;

function TabsLab() {
  return (
    <>
      <Panel
        title="Order #1042"
        description="The label opens in a new tab (target=_blank). Your test has to switch to that tab to read it."
      >
        <p className="text-sm">
          Shipped with Parcel Express.{' '}
          <a href="/apps/widgets/tabs/label?order=1042" target="_blank" rel="noopener">
            Open shipping label
          </a>
        </p>
      </Panel>
      <AddressPicker />
      <DelayedInvoice />
    </>
  );
}

/** A popup from window.open that answers through postMessage, then closes itself. */
function AddressPicker() {
  const [address, setAddress] = useState<Address | null>(null);

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      // Only trust messages from our own origin, shaped the way the address book sends them.
      if (event.origin !== window.location.origin || event.data?.type !== ADDRESS_MESSAGE) return;
      setAddress(event.data.address as Address);
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  function openBook() {
    window.open('/apps/widgets/tabs/address-book', 'address-book', 'popup,width=480,height=640');
  }

  return (
    <Panel
      title="Checkout"
      description="Choose an address in the popup window; it sends your choice back to this page with postMessage."
    >
      <div>
        <button type="button" className="app-btn" onClick={openBook}>
          Choose delivery address
        </button>
      </div>
      <Status>{address ? `Delivering to ${address.label}: ${address.lines.join(', ')}` : ''}</Status>
    </Panel>
  );
}

/** Opens a new tab 1.5 s after the click, like a report that has to be generated first. */
function DelayedInvoice() {
  const [state, setState] = useState<'idle' | 'working' | 'opened' | 'blocked'>('idle');
  const href = `/apps/widgets/tabs/invoice?number=${INVOICE}`;

  function generate() {
    setState('working');
    setTimeout(() => {
      const tab = window.open(href, '_blank');
      setState(tab ? 'opened' : 'blocked');
    }, INVOICE_DELAY_MS);
  }

  return (
    <Panel
      title="Billing"
      description="The invoice takes a moment to generate, then opens in a new tab by itself."
    >
      <div>
        <button type="button" className="app-btn" onClick={generate} disabled={state === 'working'}>
          Generate invoice
        </button>
      </div>
      <Status>
        {state === 'working' && `Generating invoice ${INVOICE}…`}
        {state === 'opened' && `Invoice ${INVOICE} opened in a new tab.`}
        {state === 'blocked' && (
          <>
            Your browser blocked the new tab. <a href={href}>Open invoice {INVOICE}</a>
          </>
        )}
      </Status>
    </Panel>
  );
}

export default ready(TabsLab);
