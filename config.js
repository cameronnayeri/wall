// Paste these two from Supabase: Project Settings > API.
// Leave them empty and the app still works, but only on one device.
window.WALL = {
  url: 'https://txlnobzvcsasdqicgwcz.supabase.co',      // like https://abcdefgh.supabase.co
  key: 'sb_publishable_WSLoUM3hZXxA9ugw6y3YeQ_ZkKm3X51',      // the "anon" or "publishable" key. Never the secret one.
  lat: 42.37,   // Cambridge, MA. Used for the weather.
  lon: -71.11,
  board: 'good-w8twljfeosy',   // your Are.na channel. Pictures come from the channels its images also sit in.
  smallest: 1000               // skip pictures with a side shorter than this, in pixels.
};
