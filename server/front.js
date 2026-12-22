/*
  The front door (front-door/worker.js) is the public Worker that copies of District can talk to: for the hosted AI
  when they have no Workers of their own, and for the user count on the home page.

  Its address is not secret. Put it in FRONT_DOOR to have every copy use it, or set AI_FRONT in .env
  (AI_FRONT=off uses none). AI_FRONT_KEY is only for the front door owner's own site.
*/
const FRONT_DOOR = 'https://district-door.nineloavesstudios.workers.dev';

export const webAddress = (value) => { const v = String(value || '').trim().replace(/\/+$/, ''); return /^https?:\/\/[^\s]+$/i.test(v) ? v : ''; };

export function frontDoor(env) {
  const url = /^(off|0|no)$/i.test(env('AI_FRONT')) ? '' : webAddress(env('AI_FRONT') || FRONT_DOOR);
  const headers = () => ({
    'content-type': 'application/json', 'user-agent': 'District', accept: 'application/json, text/event-stream',
    ...(env('AI_FRONT_KEY') ? { 'x-district-key': env('AI_FRONT_KEY') } : {})
  });
  return { url, headers };
}
