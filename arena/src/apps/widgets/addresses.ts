/** Saved addresses shown in the address-book popup. */
export interface Address {
  label: string;
  lines: string[];
}

/** The `type` of the postMessage the address book sends to its opener. */
export const ADDRESS_MESSAGE = 'widgets:address';

export const addresses: Address[] = [
  { label: 'Home', lines: ['14 Willow Lane', 'Bristol BS8 1TH'] },
  { label: 'Office', lines: ['22 Canal Street', 'Leeds LS1 4AB'] },
  { label: 'Warehouse', lines: ['Unit 7, Dockside Park', 'Hull HU9 1PQ'] },
];

/** A stable tracking number for an order, so the label page always shows the same value. */
export const trackingNumber = (order: number): string =>
  `TRK-${order}-${String((order * 7919) % 10000).padStart(4, '0')}`;
