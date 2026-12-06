class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
    this.expose = true;
  }
}
const fail = (status, message) => {
  throw new HttpError(status, message);
};
function field(body, name, maximum = 255, optional = false) {
  const value = typeof body[name] === 'string' ? body[name].trim() : '';
  if ((!value && !optional) || value.length > maximum)
    fail(400, `Please check ${name.replaceAll('_', ' ')} (maximum ${maximum} characters).`);
  return value || null;
}
function choice(body, name, options) {
  const value = field(body, name);
  if (!options.includes(value)) fail(400, `Choose a valid ${name.replaceAll('_', ' ')}.`);
  return value;
}
function number(body, name, low, high) {
  const value = Number(field(body, name));
  if (!Number.isInteger(value) || value < low || value > high)
    fail(400, `${name} must be between ${low} and ${high}.`);
  return value;
}
function today() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}
function validDate(body, name, optional = false, future = false) {
  const value = field(body, name, 10, optional);
  if (!value) return null;
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString().slice(0, 10) !== value
  )
    fail(400, 'Enter a valid date.');
  if (!future && value > today()) fail(400, 'This date cannot be in the future.');
  return value;
}
function credentials(body) {
  const username = field(body, 'username', 20);
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username))
    fail(400, 'Use 3–20 letters, numbers, or underscores for the username.');
  const email = field(body, 'email');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Enter a valid email address.');
  const password = typeof body.password === 'string' ? body.password : '';
  if (password.length < 8 || Buffer.byteLength(password) > 72)
    fail(400, 'Use at least 8 characters and at most 72 UTF-8 bytes for the password.');
  return { username, email, password };
}

module.exports = { HttpError, fail, field, choice, number, today, validDate, credentials };
