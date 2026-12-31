// What can be asked of the game on its command line, in a shortcut or in Steam's launch options.
//   --fullscreen  --windowed  --size=1280x720  --join=CODE
/** Reads the command line. Anything unknown or malformed is ignored. */
exports.read = argv => {
  const val = k => { const i = argv.findIndex(a => a === `--${k}` || a.startsWith(`--${k}=`)); return i < 0 ? null : argv[i].includes('=') ? argv[i].slice(k.length + 3) : argv[i + 1] ?? ''; }, has = k => argv.includes('--' + k);
  const size = /^(\d{3,5})x(\d{3,5})$/i.exec(val('size') ?? ''), join = /^[A-Z0-9]{5}$/.exec((val('join') ?? '').toUpperCase());
  return { full: has('windowed') || size ? false : has('fullscreen') ? true : null, size: size ? { width: Math.max(900, +size[1]), height: Math.max(600, +size[2]) } : null, join: join ? join[0] : null };
};
