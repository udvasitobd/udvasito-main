/**
 * Scheduled jobs (specs §6.6). Hourly: pauses that have ended → available + NTF-13. Ending suspensions and expiring
 * phone verifications join this list with their features; the daily 03:00 jobs (NTF-11, NTF-12, retention, backups)
 * come with theirs.
 */
import { cronJobs } from 'convex/server';

import { internal } from './_generated/api';

const crons = cronJobs();

crons.hourly('end availability pauses', { minuteUTC: 0 }, internal.donors.endPauses, {});

export default crons;
