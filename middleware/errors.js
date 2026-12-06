function notFound(req, res) {
  res
    .status(404)
    .render('error.html', { code: 404, message: "We couldn't find that page or record." });
}
async function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  await req.app.locals.db.rollback();
  const conflict =
    [1062, 1451, 1452, 1644].includes(error.errno) || /constraint failed/i.test(error.message);
  const status = conflict ? 409 : error.status || 500;
  const message = error.expose
    ? error.message
    : conflict
      ? 'This change conflicts with an existing or linked record. Reload and check related records.'
      : 'The request could not be completed. Please try again.';
  // Keep SQL messages and credentials out of the browser.
  if (status >= 500) console.error('Request failed:', error.code || error.name);
  res.status(status).render('error.html', { code: status, message }, (renderError, html) => {
    if (renderError)
      res.type('text/plain').send('The request could not be completed. Please try again.');
    else res.send(html);
  });
}
module.exports = { notFound, errorHandler };
