// Paste these two from Supabase: Project Settings > API.
// Leave them empty and the app still works, but only on one device.
window.WALL = {
  url: 'https://txlnobzvcsasdqicgwcz.supabase.co',      // like https://abcdefgh.supabase.co
  key: 'sb_publishable_WSLoUM3hZXxA9ugw6y3YeQ_ZkKm3X51',      // the "anon" or "publishable" key. Never the secret one.
  lat: 42.37,   // Cambridge, MA. Used for the weather.
  lon: -71.11,
  // Are.na channels the pictures come from: the last part of the link, then a name to show.
  boards: [
    ['gd-aesthetic-container', 'GD aesthetic container'],
    ['aesthetic-animals', 'Aesthetic animals'],
    ['1990s-2000s-cyber-aesthetic', '1990s-2000s cyber aesthetic'],
    ['no-man-s-land-aesthetic', "No man's land aesthetic"],
    ['tech-n-jza7yp0_0', 'Tech'],
    ['objects-dooj20j30bu', 'Objects']
  ],
  repo: 'cameronnayeri/wall',   // where changes made by Claude wait for your OK.
  smallest: 1000               // skip pictures with a side shorter than this, in pixels.
};
