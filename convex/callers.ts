/**
 * For `memberAction` (`_lib/auth.ts`) only: actions have no database, so the caller is loaded here. Internal — never
 * callable by clients; it runs with the identity of the action that calls it.
 */
import { internalQuery } from './_generated/server';
import { loadCaller, type Caller } from './_lib/auth';

export const forAction = internalQuery({
  args: {},
  handler: (ctx): Promise<Caller> => loadCaller(ctx, { role: 'member' }, 'mutation'),
});
