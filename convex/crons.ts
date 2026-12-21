/**
 * Scheduled jobs (specs §6.6). Every 5 minutes: the dashboard and public numbers (`stats.computeSnapshots`).
 * Hourly: pauses that have ended → available + NTF-13; suspensions that have ended → active. Daily 03:00
 * Asia/Dhaka (21:00 UTC): retention — deletions due (S-27); the free-tier usage count (SCR-A08); reminders NTF-11 and
 * NTF-12 (`reminders.daily`, only while `features.reminders` is on — Q-084). Monday 09:00 Asia/Dhaka (03:00 UTC): the
 * weekly summary (`ai.weekly.run`, only while `features.weeklySummary` is on — Q-092). Expiring phone verifications
 * and the other daily jobs (the rest of retention, backups) join this list with their features.
 */
import { cronJobs } from 'convex/server';

import { internal } from './_generated/api';

const crons = cronJobs();

crons.interval('stats snapshots', { minutes: 5 }, internal.stats.computeSnapshots, {});
crons.hourly('end availability pauses', { minuteUTC: 0 }, internal.donors.endPauses, {});
crons.hourly('end suspensions', { minuteUTC: 0 }, internal.admin.people.endSuspensions, {});
crons.daily('retention', { hourUTC: 21, minuteUTC: 0 }, internal.retention.daily, {});
crons.daily('usage counters', { hourUTC: 21, minuteUTC: 0 }, internal.usage.measure, {});
crons.daily('reminders', { hourUTC: 21, minuteUTC: 0 }, internal.reminders.daily, {});
crons.weekly('weekly summary', { dayOfWeek: 'monday', hourUTC: 3, minuteUTC: 0 }, internal.ai.weekly.run, {});

export default crons;
