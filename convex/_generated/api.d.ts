/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as _lib_admins from "../_lib/admins.js";
import type * as _lib_alertText from "../_lib/alertText.js";
import type * as _lib_audit from "../_lib/audit.js";
import type * as _lib_auth from "../_lib/auth.js";
import type * as _lib_blocks from "../_lib/blocks.js";
import type * as _lib_bloodBanks from "../_lib/bloodBanks.js";
import type * as _lib_claims from "../_lib/claims.js";
import type * as _lib_cloudinary from "../_lib/cloudinary.js";
import type * as _lib_copy from "../_lib/copy.js";
import type * as _lib_deletion from "../_lib/deletion.js";
import type * as _lib_donors from "../_lib/donors.js";
import type * as _lib_duplicates from "../_lib/duplicates.js";
import type * as _lib_environment from "../_lib/environment.js";
import type * as _lib_errors from "../_lib/errors.js";
import type * as _lib_events from "../_lib/events.js";
import type * as _lib_intakePlaces from "../_lib/intakePlaces.js";
import type * as _lib_myData from "../_lib/myData.js";
import type * as _lib_network from "../_lib/network.js";
import type * as _lib_outcomes from "../_lib/outcomes.js";
import type * as _lib_places from "../_lib/places.js";
import type * as _lib_practice from "../_lib/practice.js";
import type * as _lib_push from "../_lib/push.js";
import type * as _lib_random from "../_lib/random.js";
import type * as _lib_rateLimits from "../_lib/rateLimits.js";
import type * as _lib_requestFacts from "../_lib/requestFacts.js";
import type * as _lib_requestLifecycle from "../_lib/requestLifecycle.js";
import type * as _lib_requestPlace from "../_lib/requestPlace.js";
import type * as _lib_settings from "../_lib/settings.js";
import type * as _lib_shareText from "../_lib/shareText.js";
import type * as _lib_sharedLinks from "../_lib/sharedLinks.js";
import type * as _lib_slips from "../_lib/slips.js";
import type * as _lib_slots from "../_lib/slots.js";
import type * as _lib_telegram from "../_lib/telegram.js";
import type * as _lib_trips from "../_lib/trips.js";
import type * as _lib_usage from "../_lib/usage.js";
import type * as _lib_verification from "../_lib/verification.js";
import type * as _lib_visibility from "../_lib/visibility.js";
import type * as _lib_volunteers from "../_lib/volunteers.js";
import type * as admin_ai from "../admin/ai.js";
import type * as admin_audit from "../admin/audit.js";
import type * as admin_bootstrap from "../admin/bootstrap.js";
import type * as admin_dashboard from "../admin/dashboard.js";
import type * as admin_demo from "../admin/demo.js";
import type * as admin_directory from "../admin/directory.js";
import type * as admin_faq from "../admin/faq.js";
import type * as admin_moderation from "../admin/moderation.js";
import type * as admin_ops from "../admin/ops.js";
import type * as admin_people from "../admin/people.js";
import type * as admin_seed from "../admin/seed.js";
import type * as admin_seedStaging from "../admin/seedStaging.js";
import type * as admin_settings from "../admin/settings.js";
import type * as admin_usage from "../admin/usage.js";
import type * as ai_assistant from "../ai/assistant.js";
import type * as ai_evalIntake from "../ai/evalIntake.js";
import type * as ai_gemini from "../ai/gemini.js";
import type * as ai_prompts from "../ai/prompts.js";
import type * as ai_usage from "../ai/usage.js";
import type * as ai_weekly from "../ai/weekly.js";
import type * as assistant from "../assistant.js";
import type * as auth from "../auth.js";
import type * as blocks from "../blocks.js";
import type * as callers from "../callers.js";
import type * as campaigns from "../campaigns.js";
import type * as consents from "../consents.js";
import type * as crons from "../crons.js";
import type * as donors from "../donors.js";
import type * as flags from "../flags.js";
import type * as hospitals from "../hospitals.js";
import type * as http from "../http.js";
import type * as intake from "../intake.js";
import type * as lifecycle from "../lifecycle.js";
import type * as maps from "../maps.js";
import type * as matching from "../matching.js";
import type * as migrations from "../migrations.js";
import type * as notifications from "../notifications.js";
import type * as phoneVerification from "../phoneVerification.js";
import type * as places from "../places.js";
import type * as practice from "../practice.js";
import type * as profiles from "../profiles.js";
import type * as public_ from "../public.js";
import type * as push from "../push.js";
import type * as reminders from "../reminders.js";
import type * as reports from "../reports.js";
import type * as requests from "../requests.js";
import type * as responses from "../responses.js";
import type * as retention from "../retention.js";
import type * as rules_aiQuota from "../rules/aiQuota.js";
import type * as rules_assistant from "../rules/assistant.js";
import type * as rules_availability from "../rules/availability.js";
import type * as rules_board from "../rules/board.js";
import type * as rules_compatibility from "../rules/compatibility.js";
import type * as rules_donationHistory from "../rules/donationHistory.js";
import type * as rules_donor from "../rules/donor.js";
import type * as rules_donorSearch from "../rules/donorSearch.js";
import type * as rules_duplicates from "../rules/duplicates.js";
import type * as rules_duty from "../rules/duty.js";
import type * as rules_eligibility from "../rules/eligibility.js";
import type * as rules_environment from "../rules/environment.js";
import type * as rules_faq from "../rules/faq.js";
import type * as rules_flags from "../rules/flags.js";
import type * as rules_hospitals from "../rules/hospitals.js";
import type * as rules_intakeEval from "../rules/intakeEval.js";
import type * as rules_intakeMerge from "../rules/intakeMerge.js";
import type * as rules_intakeParser from "../rules/intakeParser.js";
import type * as rules_lifecycle from "../rules/lifecycle.js";
import type * as rules_limits from "../rules/limits.js";
import type * as rules_map from "../rules/map.js";
import type * as rules_moderation from "../rules/moderation.js";
import type * as rules_myData from "../rules/myData.js";
import type * as rules_outcomes from "../rules/outcomes.js";
import type * as rules_people from "../rules/people.js";
import type * as rules_phoneText from "../rules/phoneText.js";
import type * as rules_places from "../rules/places.js";
import type * as rules_practice from "../rules/practice.js";
import type * as rules_ranking from "../rules/ranking.js";
import type * as rules_redaction from "../rules/redaction.js";
import type * as rules_reminders from "../rules/reminders.js";
import type * as rules_reports from "../rules/reports.js";
import type * as rules_request from "../rules/request.js";
import type * as rules_responses from "../rules/responses.js";
import type * as rules_settings from "../rules/settings.js";
import type * as rules_slips from "../rules/slips.js";
import type * as rules_stats from "../rules/stats.js";
import type * as rules_time from "../rules/time.js";
import type * as rules_usage from "../rules/usage.js";
import type * as rules_validation from "../rules/validation.js";
import type * as rules_verification from "../rules/verification.js";
import type * as rules_waves from "../rules/waves.js";
import type * as rules_weekly from "../rules/weekly.js";
import type * as rules_words from "../rules/words.js";
import type * as slips from "../slips.js";
import type * as stats from "../stats.js";
import type * as support from "../support.js";
import type * as supportInternal from "../supportInternal.js";
import type * as telegram from "../telegram.js";
import type * as trips from "../trips.js";
import type * as usage from "../usage.js";
import type * as volunteers from "../volunteers.js";
import type * as webPush from "../webPush.js";
import type * as weekly from "../weekly.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  "_lib/admins": typeof _lib_admins;
  "_lib/alertText": typeof _lib_alertText;
  "_lib/audit": typeof _lib_audit;
  "_lib/auth": typeof _lib_auth;
  "_lib/blocks": typeof _lib_blocks;
  "_lib/bloodBanks": typeof _lib_bloodBanks;
  "_lib/claims": typeof _lib_claims;
  "_lib/cloudinary": typeof _lib_cloudinary;
  "_lib/copy": typeof _lib_copy;
  "_lib/deletion": typeof _lib_deletion;
  "_lib/donors": typeof _lib_donors;
  "_lib/duplicates": typeof _lib_duplicates;
  "_lib/environment": typeof _lib_environment;
  "_lib/errors": typeof _lib_errors;
  "_lib/events": typeof _lib_events;
  "_lib/intakePlaces": typeof _lib_intakePlaces;
  "_lib/myData": typeof _lib_myData;
  "_lib/network": typeof _lib_network;
  "_lib/outcomes": typeof _lib_outcomes;
  "_lib/places": typeof _lib_places;
  "_lib/practice": typeof _lib_practice;
  "_lib/push": typeof _lib_push;
  "_lib/random": typeof _lib_random;
  "_lib/rateLimits": typeof _lib_rateLimits;
  "_lib/requestFacts": typeof _lib_requestFacts;
  "_lib/requestLifecycle": typeof _lib_requestLifecycle;
  "_lib/requestPlace": typeof _lib_requestPlace;
  "_lib/settings": typeof _lib_settings;
  "_lib/shareText": typeof _lib_shareText;
  "_lib/sharedLinks": typeof _lib_sharedLinks;
  "_lib/slips": typeof _lib_slips;
  "_lib/slots": typeof _lib_slots;
  "_lib/telegram": typeof _lib_telegram;
  "_lib/trips": typeof _lib_trips;
  "_lib/usage": typeof _lib_usage;
  "_lib/verification": typeof _lib_verification;
  "_lib/visibility": typeof _lib_visibility;
  "_lib/volunteers": typeof _lib_volunteers;
  "admin/ai": typeof admin_ai;
  "admin/audit": typeof admin_audit;
  "admin/bootstrap": typeof admin_bootstrap;
  "admin/dashboard": typeof admin_dashboard;
  "admin/demo": typeof admin_demo;
  "admin/directory": typeof admin_directory;
  "admin/faq": typeof admin_faq;
  "admin/moderation": typeof admin_moderation;
  "admin/ops": typeof admin_ops;
  "admin/people": typeof admin_people;
  "admin/seed": typeof admin_seed;
  "admin/seedStaging": typeof admin_seedStaging;
  "admin/settings": typeof admin_settings;
  "admin/usage": typeof admin_usage;
  "ai/assistant": typeof ai_assistant;
  "ai/evalIntake": typeof ai_evalIntake;
  "ai/gemini": typeof ai_gemini;
  "ai/prompts": typeof ai_prompts;
  "ai/usage": typeof ai_usage;
  "ai/weekly": typeof ai_weekly;
  assistant: typeof assistant;
  auth: typeof auth;
  blocks: typeof blocks;
  callers: typeof callers;
  campaigns: typeof campaigns;
  consents: typeof consents;
  crons: typeof crons;
  donors: typeof donors;
  flags: typeof flags;
  hospitals: typeof hospitals;
  http: typeof http;
  intake: typeof intake;
  lifecycle: typeof lifecycle;
  maps: typeof maps;
  matching: typeof matching;
  migrations: typeof migrations;
  notifications: typeof notifications;
  phoneVerification: typeof phoneVerification;
  places: typeof places;
  practice: typeof practice;
  profiles: typeof profiles;
  public: typeof public_;
  push: typeof push;
  reminders: typeof reminders;
  reports: typeof reports;
  requests: typeof requests;
  responses: typeof responses;
  retention: typeof retention;
  "rules/aiQuota": typeof rules_aiQuota;
  "rules/assistant": typeof rules_assistant;
  "rules/availability": typeof rules_availability;
  "rules/board": typeof rules_board;
  "rules/compatibility": typeof rules_compatibility;
  "rules/donationHistory": typeof rules_donationHistory;
  "rules/donor": typeof rules_donor;
  "rules/donorSearch": typeof rules_donorSearch;
  "rules/duplicates": typeof rules_duplicates;
  "rules/duty": typeof rules_duty;
  "rules/eligibility": typeof rules_eligibility;
  "rules/environment": typeof rules_environment;
  "rules/faq": typeof rules_faq;
  "rules/flags": typeof rules_flags;
  "rules/hospitals": typeof rules_hospitals;
  "rules/intakeEval": typeof rules_intakeEval;
  "rules/intakeMerge": typeof rules_intakeMerge;
  "rules/intakeParser": typeof rules_intakeParser;
  "rules/lifecycle": typeof rules_lifecycle;
  "rules/limits": typeof rules_limits;
  "rules/map": typeof rules_map;
  "rules/moderation": typeof rules_moderation;
  "rules/myData": typeof rules_myData;
  "rules/outcomes": typeof rules_outcomes;
  "rules/people": typeof rules_people;
  "rules/phoneText": typeof rules_phoneText;
  "rules/places": typeof rules_places;
  "rules/practice": typeof rules_practice;
  "rules/ranking": typeof rules_ranking;
  "rules/redaction": typeof rules_redaction;
  "rules/reminders": typeof rules_reminders;
  "rules/reports": typeof rules_reports;
  "rules/request": typeof rules_request;
  "rules/responses": typeof rules_responses;
  "rules/settings": typeof rules_settings;
  "rules/slips": typeof rules_slips;
  "rules/stats": typeof rules_stats;
  "rules/time": typeof rules_time;
  "rules/usage": typeof rules_usage;
  "rules/validation": typeof rules_validation;
  "rules/verification": typeof rules_verification;
  "rules/waves": typeof rules_waves;
  "rules/weekly": typeof rules_weekly;
  "rules/words": typeof rules_words;
  slips: typeof slips;
  stats: typeof stats;
  support: typeof support;
  supportInternal: typeof supportInternal;
  telegram: typeof telegram;
  trips: typeof trips;
  usage: typeof usage;
  volunteers: typeof volunteers;
  webPush: typeof webPush;
  weekly: typeof weekly;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  betterAuth: import("@convex-dev/better-auth/_generated/component.js").ComponentApi<"betterAuth">;
  pushNotifications: import("@convex-dev/expo-push-notifications/_generated/component.js").ComponentApi<"pushNotifications">;
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
};
