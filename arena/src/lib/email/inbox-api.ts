import { z } from 'zod';
import { apiError } from '../http';
import { addressFromParam, isTestInboxAddress } from './inbox';

const Query = z.object({ subject: z.string().max(200).optional() });

/** Validates the address and query of a public inbox request: the address, or the error Response. */
export function inboxRequest(
  rawAddress: string | undefined,
  url: URL,
): { address: string; subject?: string } | { response: Response } {
  const address = addressFromParam(rawAddress);
  if (!isTestInboxAddress(address)) {
    return {
      response: apiError(
        400,
        'inbox_not_public',
        'Only addresses ending in @inbox.test have a public inbox. Mail to other addresses is never shown.',
      ),
    };
  }
  const query = Query.safeParse(Object.fromEntries(url.searchParams));
  if (!query.success) {
    return {
      response: apiError(422, 'validation_failed', 'Some query parameters are invalid.', {
        subject: 'Too long.',
      }),
    };
  }
  return { address, subject: query.data.subject };
}
