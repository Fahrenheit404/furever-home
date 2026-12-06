const nunjucks = require('nunjucks');
const path = require('node:path');
const { today } = require('../utils/validation');

const roleNames = {
  user: 'Adopter',
  admin: 'Shelter staff',
  vet: 'Veterinarian',
  developer: 'Developer',
};
const routes = {
  pets: '/pets',
  login: '/login',
  register: '/register',
  logout: '/logout',
  profile: '/profile',
  dashboard: '/staff',
  manage_pets: '/staff/pets',
  applications: '/applications',
  shelters: '/shelters',
  team: '/team',
  patients: '/patients',
  medical: '/medical',
  system: '/system',
  logs: '/logs',
  configuration: '/configuration',
  accounts: '/accounts',
};
function urlFor(endpoint, options = {}) {
  const opts = { ...options };
  delete opts.__keywords;
  let url = routes[endpoint];
  const take = (key) => {
    const value = opts[key];
    delete opts[key];
    return encodeURIComponent(value);
  };
  if (endpoint === 'static') url = '/static/' + take('filename');
  if (endpoint === 'pet_detail') url = '/pets/' + take('pet_id');
  if (endpoint === 'edit_pet')
    url = opts.pet_id ? '/staff/pets/' + take('pet_id') + '/edit' : '/staff/pets/new';
  if (endpoint === 'delete_pet') url = '/staff/pets/' + take('pet_id') + '/delete';
  if (endpoint === 'application_action')
    url = '/applications/' + take('application_id') + '/' + take('action');
  if (endpoint === 'edit_medical')
    url = opts.record_id
      ? '/medical/' + take('record_id') + '/edit'
      : '/medical/new/' + take('pet_id');
  if (endpoint === 'delete_medical') url = '/medical/' + take('record_id') + '/delete';
  if (endpoint === 'review') url = '/reviews/' + take('sid') + '/' + take('action');
  if (endpoint === 'delete_account') url = '/accounts/' + take('username') + '/delete';
  if (!url) throw new Error('Unknown internal route');
  const query = new URLSearchParams(Object.entries(opts).filter(([, v]) => v != null));
  return url + (query.size ? '?' + query.toString() : '');
}

function configureViews(app, root) {
  nunjucks.installJinjaCompat();
  const env = nunjucks.configure(path.join(root, 'views'), {
    autoescape: true,
    express: app,
    noCache: true,
  });
  env.addGlobal('url_for', urlFor);
  env.addFilter('repeat', (value, times) => String(value).repeat(Number(times)));
  env.addFilter('format', (value, number) =>
    String(value).replace('%.1f', Number(number).toFixed(1)),
  );
  app.set('view engine', 'html');
  return (req, res, next) => {
    res.locals.role_names = roleNames;
    res.locals.backend = app.locals.config.backend;
    res.locals.today = today();
    res.locals.session = req.session;
    res.locals.request = { endpoint: '', form: req.body };
    res.locals.g = req;
    res.locals.get_flashed_messages = () => {
      const messages = req.session.messages || [];
      delete req.session.messages;
      return messages;
    };
    next();
  };
}

module.exports = { roleNames, routes, configureViews };
