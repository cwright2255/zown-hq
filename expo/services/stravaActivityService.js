// services/stravaActivityService.js
//
// Asks the getRookActivities cloud function for the person's Strava activities on some days (lib/stravaActivities.js has the days and the
// words). The answer goes to the Strava activities screen and nowhere else: it is not saved, not counted for anything and not given to
// the Coach (Strava's API agreement: the athlete's own screen only). A failure is thrown, and the screen decides what to show.
import { callProxy } from '@/services/callProxy';
import { cleanActivities } from '@/lib/stravaActivities';

/** { activities, failedDays } for the days (a list of "YYYY-MM-DD"). */
export async function fetchStravaActivities(days) {
  const answer = await callProxy('getRookActivities', { days });
  const failed = Number(answer && answer.failedDays);
  return {
    activities: cleanActivities(answer && answer.activities),
    failedDays: Number.isFinite(failed) && failed > 0 ? Math.floor(failed) : 0,
  };
}
