// Preserve integer IDs beyond JavaScript's safe range as decimal strings.
// Match quoted strings first so digits inside text are left untouched.
export function parseNanokaJson(text) {
  return JSON.parse(text.replace(/"(?:\\.|[^"\\])*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g, (token) => {
    if (/^-?\d+$/.test(token) && !Number.isSafeInteger(Number(token))) return JSON.stringify(token);
    return token;
  }));
}
